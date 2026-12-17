import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

function loadEnvFileIfPresent(filePath: string, protectedKeys: Set<string>): void {
  if (!existsSync(filePath)) return;
  const content = readFileSync(filePath, 'utf-8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    if (!key || protectedKeys.has(key)) continue;
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

function loadProjectEnv(): void {
  const preExistingKeys = new Set(Object.keys(process.env));
  loadEnvFileIfPresent(path.resolve(process.cwd(), '.env'), preExistingKeys);
  loadEnvFileIfPresent(path.resolve(process.cwd(), '.env.local'), preExistingKeys);
}

function initFirebaseAdmin(): void {
  if (getApps().length > 0) return;

  const projectId =
    process.env.VITE_FIREBASE_PROJECT_ID?.trim() ||
    process.env.GOOGLE_CLOUD_PROJECT?.trim() ||
    'wiki-parfum-br';

  const serviceAccountPath = process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim();
  if (serviceAccountPath && existsSync(serviceAccountPath)) {
    const serviceAccount = JSON.parse(readFileSync(serviceAccountPath, 'utf-8'));
    initializeApp({
      credential: cert(serviceAccount),
      projectId: serviceAccount.project_id ?? projectId,
    });
    return;
  }

  initializeApp({ projectId });
}

async function main(): Promise<void> {
  loadProjectEnv();

  const args = process.argv.slice(2);
  const revoke = args.includes('--revoke');
  const email = args.find((arg) => !arg.startsWith('--'))?.trim();

  if (!email) {
    console.error('Uso: npm run firebase:set-admin -- <email-do-usuario> [--revoke]');
    process.exit(1);
  }

  initFirebaseAdmin();

  const auth = getAuth();
  const db = getFirestore();
  const userRecord = await auth.getUserByEmail(email);
  const existingClaims = userRecord.customClaims ?? {};

  if (revoke) {
    const nextClaims = { ...existingClaims };
    delete nextClaims.admin;
    await auth.setCustomUserClaims(userRecord.uid, nextClaims);
    await db.collection('admins').doc(userRecord.uid).delete();
    console.log(
      `Permissão de administrador removida para ${userRecord.email} (uid: ${userRecord.uid}).`,
    );
  } else {
    await auth.setCustomUserClaims(userRecord.uid, {
      ...existingClaims,
      admin: true,
    });
    await db.collection('admins').doc(userRecord.uid).set({
      uid: userRecord.uid,
      email: userRecord.email ?? email,
      role: 'admin',
      updatedAt: new Date().toISOString(),
    });
    console.log(
      `Usuário ${userRecord.email} (uid: ${userRecord.uid}) definido como administrador.`,
    );
    console.log(
      'Importante: se já estiver logado no navegador, saia e entre novamente para renovar as credenciais.',
    );
  }
}

void main().catch((error: unknown) => {
  console.error('Falha ao atualizar permissão de administrador:', error);
  process.exit(1);
});
