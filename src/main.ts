import { render } from 'lit-html';
import { setActionsTranslator } from './store/actions';
import { boot } from './store/data';
import { setImporterTranslator } from './store/importer';
import { trackPage } from './store/route';
import { onChange } from './store/state';
import { appView } from './views/app';
import { setUi, ui } from './views/common';

if (import.meta.env.DEV) {
  const { seedDev } = await import('./dev-tools');
  const { installDevPotok } = await import('./potok-dev');
  seedDev();
  installDevPotok();
}

// No top-level await below this point: the build wrapper (vite.config.ts) runs
// this code inside a plain function.

const root = document.querySelector<HTMLElement>('#budzet')!;

setUi(document.documentElement.lang);
setActionsTranslator(ui.t);
setImporterTranslator(ui.t);
onChange(() => render(appView(), root));
render(appView(), root);
// The screen the page's address names, and every one Back brings, once the
// budget is read: what a viewer may open tells which screens they may be on.
void boot(ui.t)
  .catch(() => {})
  .then(() => trackPage());
