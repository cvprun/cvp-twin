import {Boxes, Download, FilePlus, SquarePlus} from 'lucide-react';
import {useTranslation} from 'react-i18next';

import CvpLogo from '~/chrome/CvpLogo';
import {
  GitHubIcon,
  ICON_LINK_CLASS,
  LanguageSwitcher,
  ThemeSwitcher,
} from '~/chrome/Switchers';
import {Button} from '~/ui/button';

export const REPOSITORY_URL = 'https://github.com/cvprun/cvp-twin';
export const HOME_URL = 'https://www.cvp.run';

export interface TopBarProps {
  /** 씬이 열려 있는가. 없으면 내보내기가 없다. */
  hasScene: boolean;
  onAddFiles: () => void;
  onExport: () => void;
  onNewScene: () => void;
  onSamples: () => void;
}

/** 위 띠: CVP 로고(홈페이지) · 앱 이름 · 파일 더하기 · 새 씬 · 견본 · 내보내기 · 언어 · 테마 · 저장소. */
export default function TopBar({
  hasScene,
  onAddFiles,
  onExport,
  onNewScene,
  onSamples,
}: TopBarProps) {
  const {t} = useTranslation();

  return (
    <header className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
      <a
        href={HOME_URL}
        target="_blank"
        rel="noreferrer"
        aria-label={t('app.home')}
        className="rounded-sm text-foreground focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
      >
        <CvpLogo className="h-6 w-auto" />
      </a>
      <h1 className="mr-2 text-sm font-semibold">{t('app.title')}</h1>
      <Button variant="outline" size="sm" onClick={onAddFiles}>
        <FilePlus />
        {t('topbar.addFiles')}
      </Button>
      <Button variant="outline" size="sm" onClick={onNewScene}>
        <SquarePlus />
        {t('topbar.newScene')}
      </Button>
      {hasScene && (
        <Button variant="outline" size="sm" onClick={onSamples}>
          <Boxes />
          {t('topbar.samples')}
        </Button>
      )}
      {hasScene && (
        <Button variant="outline" size="sm" onClick={onExport}>
          <Download />
          {t('topbar.export')}
        </Button>
      )}
      <div className="ml-auto flex items-center gap-2">
        <LanguageSwitcher />
        <ThemeSwitcher />
        <a
          href={REPOSITORY_URL}
          target="_blank"
          rel="noreferrer"
          aria-label={t('app.repository')}
          className={ICON_LINK_CLASS}
        >
          <GitHubIcon className="size-4" />
        </a>
      </div>
    </header>
  );
}
