import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {I18nextProvider} from 'react-i18next';
import {config as zodConfig} from 'zod';

import App from '~/App';
import {installTheme} from '~/chrome/theme';
import {i18n} from '~/i18n';
import '~/index.css';

// package.json 의 sideEffects 가 CSS 만 부수 효과로 적으므로, i18n 은 값을 가져와 직접 쓴다
// (부수 효과만 있는 import 는 빌드에서 빠진다).
installTheme();
// zod 4 는 처음 검사할 때 `Function('')` 으로 eval 을 써도 되는지 떠본다. CSP(`script-src` 에 'unsafe-eval' 없음)가
// 그 시도를 위반으로 적으므로 떠보지 않고 해석기로만 검사하게 한다.
zodConfig({jitless: true});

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
