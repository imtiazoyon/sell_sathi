import {templateAdminPort} from './template-admin-connection.js';
import {hostedTemplatePort} from './hosted-template-connections.js';
import {currentStoreSetup} from './store-onboarding.js';
import {activeStore,availableStores} from './config.js';
import {paintConnections,paintStoreContext} from '../../modules/controller/typed/website-settings-react.js';
export function storeSettingsView(){return '<div data-store-connections-react></div>';}
export function mountStoreSettings(host,connected){const node=host?.querySelector('[data-store-connections-react]');if(node)paintConnections(node,availableStores(),activeStore().id,connected,currentStoreSetup(),hostedTemplatePort,templateAdminPort);}
export function mountStoreContext(node,connected){if(node)paintStoreContext(node,activeStore(),connected);}
