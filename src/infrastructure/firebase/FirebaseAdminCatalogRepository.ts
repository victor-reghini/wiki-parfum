import type { Perfume } from '../../domain/entities/Perfume';
import type {
  AdminPerfumeDeleteResult,
  AdminPerfumeMutationResult,
  IAdminCatalogRepository,
} from '../../domain/repositories/AdminCatalogRepository';
import { ensureCatalogRecommendations } from '../../domain/services/similarPerfumesResolver';
import {
  encodeCatalogBootstrap,
  encodeCompactCatalogIndex,
  sortPerfumesByDefaultOrder,
} from '../repositories/catalogIndexCodec';
import { getFirebaseFirestore, getFirebaseFunctions, getFirebaseStorage } from './firebaseClient';
import {
  buildFirebaseStoragePublicUrl,
  DEFAULT_FIREBASE_BOOTSTRAP_PATH,
  DEFAULT_FIREBASE_INDEX_PATH,
  type FirebaseWebConfig,
} from './firebaseConfig';

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) {
        result[k] = stripUndefinedDeep(v);
      }
    }
    return result as T;
  }
  return value;
}

async function resizeImageToWebpBlob(
  file: File,
  targetHeight: number,
  quality: number,
): Promise<Blob | null> {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) {
    return null;
  }

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      try {
        const scale = img.height > targetHeight ? targetHeight / img.height : 1;
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => resolve(blob),
          'image/webp',
          quality,
        );
      } catch {
        resolve(null);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(null);
    };

    img.src = objectUrl;
  });
}

export class FirebaseAdminCatalogRepository implements IAdminCatalogRepository {
  constructor(
    private readonly config: FirebaseWebConfig,
    private readonly functionsRegion = 'southamerica-east1',
  ) {}

  /**
   * Keeps the visual photo-search index in step with the bottle images. Best effort and not awaited
   * by the admin flow: a failure only delays the bottle until the next full index rebuild.
   */
  private refreshBottleEmbedding(
    perfume: Pick<Perfume, 'id' | 'brand' | 'name'>,
    deleted = false,
  ): void {
    void Promise.all([
      getFirebaseFunctions(this.config, this.functionsRegion),
      import('firebase/functions'),
    ])
      .then(([functions, { httpsCallable }]) =>
        httpsCallable(functions, 'refreshBottleEmbedding', { timeout: 60_000 })({
          perfumeId: perfume.id,
          brand: perfume.brand,
          name: perfume.name,
          deleted,
        }),
      )
      .catch((error: unknown) => {
        console.warn('Não foi possível atualizar o índice visual do frasco.', error);
      });
  }

  private async uploadPerfumeImage(
    perfumeId: string,
    file: File,
  ): Promise<{ readonly imageUrl: string; readonly thumbUrl: string }> {
    const [storage, { getDownloadURL, ref, uploadBytes }] = await Promise.all([
      getFirebaseStorage(this.config),
      import('firebase/storage'),
    ]);

    const mainBlob = (await resizeImageToWebpBlob(file, 480, 0.8)) ?? file;
    const thumbBlob = (await resizeImageToWebpBlob(file, 200, 0.75)) ?? mainBlob;

    const mainPath = `perfumes/${perfumeId}.webp`;
    const thumbPath = `perfumes/thumbs/${perfumeId}.webp`;

    const mainRef = ref(storage, mainPath);
    const thumbRef = ref(storage, thumbPath);

    await Promise.all([
      uploadBytes(mainRef, mainBlob, {
        contentType: mainBlob.type || 'image/webp',
        cacheControl: 'public, max-age=31536000, immutable',
      }),
      uploadBytes(thumbRef, thumbBlob, {
        contentType: thumbBlob.type || 'image/webp',
        cacheControl: 'public, max-age=31536000, immutable',
      }),
    ]);

    const [imageUrl, thumbUrl] = await Promise.all([
      getDownloadURL(mainRef).catch(() =>
        buildFirebaseStoragePublicUrl(this.config.storageBucket, mainPath),
      ),
      getDownloadURL(thumbRef).catch(() =>
        buildFirebaseStoragePublicUrl(this.config.storageBucket, thumbPath),
      ),
    ]);

    return { imageUrl, thumbUrl };
  }

  private async republishCatalogArtifacts(
    catalog: readonly Perfume[],
  ): Promise<boolean> {
    const nowIso = new Date().toISOString();
    const version = String(Date.now());

    try {
      const [db, storage, { doc, setDoc }, { ref, uploadString }] = await Promise.all([
        getFirebaseFirestore(this.config),
        getFirebaseStorage(this.config),
        import('firebase/firestore'),
        import('firebase/storage'),
      ]);

      const bootstrap = encodeCatalogBootstrap(catalog, {
        version,
        updatedAt: nowIso,
        resolveThumbUrl: (p) =>
          p.thumbUrl ??
          buildFirebaseStoragePublicUrl(
            this.config.storageBucket,
            `perfumes/thumbs/${p.id}.webp`,
          ),
      });
      const compactIndex = encodeCompactCatalogIndex(catalog, {
        version,
        updatedAt: nowIso,
        storageBucket: this.config.storageBucket,
      });

      await Promise.all([
        uploadString(ref(storage, DEFAULT_FIREBASE_BOOTSTRAP_PATH), JSON.stringify(bootstrap), 'raw', {
          contentType: 'application/json; charset=utf-8',
          cacheControl: 'public, max-age=300',
        }),
        uploadString(ref(storage, DEFAULT_FIREBASE_INDEX_PATH), JSON.stringify(compactIndex), 'raw', {
          contentType: 'application/json; charset=utf-8',
          cacheControl: 'public, max-age=300',
        }),
        setDoc(
          doc(db, 'metadata', 'catalog'),
          {
            totalCount: catalog.length,
            updatedAt: nowIso,
          },
          { merge: true },
        ),
      ]);

      return true;
    } catch {
      return false;
    }
  }

  async upsertPerfume(
    perfume: Perfume,
    currentCatalog: readonly Perfume[],
    imageFile?: File | null,
  ): Promise<AdminPerfumeMutationResult> {
    let finalPerfume = perfume;

    if (imageFile) {
      const uploaded = await this.uploadPerfumeImage(perfume.id, imageFile);
      finalPerfume = {
        ...perfume,
        imageUrl: uploaded.imageUrl,
        thumbUrl: uploaded.thumbUrl,
      };
    }

    const existingIndex = currentCatalog.findIndex((item) => item.id === finalPerfume.id);
    const mergedRaw =
      existingIndex >= 0
        ? currentCatalog.map((item) => (item.id === finalPerfume.id ? finalPerfume : item))
        : [...currentCatalog, finalPerfume];

    const withRecommendations = ensureCatalogRecommendations(mergedRaw);
    const normalizedTarget =
      withRecommendations.find((item) => item.id === finalPerfume.id) ?? finalPerfume;
    const sortedCatalog = sortPerfumesByDefaultOrder(withRecommendations);

    const [db, { doc, setDoc }] = await Promise.all([
      getFirebaseFirestore(this.config),
      import('firebase/firestore'),
    ]);
    await setDoc(doc(db, 'perfumes', normalizedTarget.id), stripUndefinedDeep(normalizedTarget));

    const publishedToStorage = await this.republishCatalogArtifacts(sortedCatalog);
    if (imageFile) {
      this.refreshBottleEmbedding(normalizedTarget);
    }

    return {
      perfume: normalizedTarget,
      catalog: sortedCatalog,
      publishedToStorage,
    };
  }

  async deletePerfume(
    perfumeId: string,
    currentCatalog: readonly Perfume[],
  ): Promise<AdminPerfumeDeleteResult> {
    const [db, { deleteDoc, doc }] = await Promise.all([
      getFirebaseFirestore(this.config),
      import('firebase/firestore'),
    ]);
    await deleteDoc(doc(db, 'perfumes', perfumeId));
    this.refreshBottleEmbedding({ id: perfumeId, brand: '', name: '' }, true);

    const filtered = currentCatalog.filter((item) => item.id !== perfumeId);
    const sortedCatalog = sortPerfumesByDefaultOrder(filtered);
    const publishedToStorage = await this.republishCatalogArtifacts(sortedCatalog);

    return {
      catalog: sortedCatalog,
      publishedToStorage,
    };
  }
}
