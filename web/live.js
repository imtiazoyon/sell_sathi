// Stable dashboard entry point. Implementation lives under modules/controller/.
import { registerRenderer as registerMarketRenderer } from './market-control/modules/ui.js';
import { render } from './modules/controller/dashboard.js';
import { bindAuthUI, bootstrapAuth } from './modules/controller/auth-ui.js';
import { bindActions } from './modules/controller/actions.js';
import { bindRouter, startPolling } from './modules/controller/router.js';

registerMarketRenderer(render);
bindAuthUI();
// Prevent native form submission while the module graph is loading.
document.getElementById('auth-submit').disabled = false;
bindActions();
bindRouter();
bootstrapAuth();
startPolling();
