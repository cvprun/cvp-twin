import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {I18nextProvider} from 'react-i18next';

// 앱이 가져오는 모듈이 zod 스키마를 만들기 전에 실행되어야 한다(`zod-jitless.ts`). 맨 앞에 둔다.
import '~/zod-jitless';
import App from '~/App';
import {installTheme} from '~/chrome/theme';
import {i18n} from '~/i18n';
import '~/index.css';

installTheme();

const root = document.getElementById('root');
if (!root) {
  throw new Error('#root 가 없다.');
}
createRoot(root).render(
  <StrictMode>
    <I18nextProvider i18n={i18n}>
      <App />
    </I18nextProvider>
  </StrictMode>
);
