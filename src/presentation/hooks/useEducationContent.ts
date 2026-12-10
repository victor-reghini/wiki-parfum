import { useCallback, useEffect, useState } from 'react';
import type { EducationContent } from '../../domain/entities/Education';
import type { AppDependencies } from '../../infrastructure/di/container';
import type { AsyncStatus } from './usePerfumeCatalog';

export function useEducationContent(dependencies: AppDependencies) {
  const [content, setContent] = useState<EducationContent | null>(null);
  const [status, setStatus] = useState<AsyncStatus>('loading');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadContent = useCallback(async () => {
    setStatus('loading');
    setErrorMessage(null);
    try {
      const data = await dependencies.getEducationContent.execute();
      setContent(data);
      setStatus('ready');
    } catch {
      setErrorMessage('Não foi possível carregar o guia educacional de perfumaria.');
      setStatus('error');
    }
  }, [dependencies.getEducationContent]);

  useEffect(() => {
    void loadContent();
  }, [loadContent]);

  return {
    content,
    status,
    errorMessage,
    retryLoad: loadContent,
  };
}
