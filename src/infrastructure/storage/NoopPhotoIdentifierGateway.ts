import type {
  IdentifyBottleRequest,
  IdentifyBottleResponse,
  IPhotoIdentifierGateway,
} from '../../domain/repositories/PhotoIdentifierGateway';

export class NoopPhotoIdentifierGateway implements IPhotoIdentifierGateway {
  readonly isAvailable = false;

  async identifyBottle(_request: IdentifyBottleRequest): Promise<IdentifyBottleResponse> {
    throw new Error(
      'A identificação por foto requer o Firebase conectado e a Cloud Function publicada.',
    );
  }

  async resendVerificationEmail(): Promise<void> {
    throw new Error('A confirmação de e-mail requer o Firebase conectado.');
  }
}
