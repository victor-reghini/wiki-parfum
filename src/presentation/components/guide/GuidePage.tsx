import type { PerfumeCategory } from '../../../domain/entities/Perfume';
import { appDependencies } from '../../../infrastructure/di/container';
import { useEducationContent } from '../../hooks/useEducationContent';
import { PerfumeryGuideView } from './PerfumeryGuideView';

interface GuidePageProps {
  readonly onExploreCategory: (category: PerfumeCategory) => void;
}

export function GuidePage({ onExploreCategory }: GuidePageProps) {
  const education = useEducationContent(appDependencies);

  return (
    <PerfumeryGuideView
      content={education.content}
      status={education.status}
      errorMessage={education.errorMessage}
      onRetry={education.retryLoad}
      onExploreCategory={onExploreCategory}
    />
  );
}
