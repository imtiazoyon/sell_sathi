import {state} from './state.js';
import {run,toast,requestRender} from './ui.js';
import {mutate,refresh} from './api.js';
import {orderScope} from './orders.js';
import {baseCfg,projectSettings,prepareSiteSettings,settingsRevision,validSiteReceipt,paintMaintenance,unmountWebsiteSettings} from '../../modules/controller/typed/website-settings-react.js';
import {createStandaloneSettings} from '../../modules/controller/typed/standalone-settings-runtime.js';
export const {cfg,maintenanceView,mountMaintenance,prepareMaintenanceRequest,saveMaintenance,handleSettingsSubmit}=createStandaloneSettings({state,orderScope,projectSettings,prepareSiteSettings,settingsRevision,validSiteReceipt,paintMaintenance,run,toast,requestRender,mutate,refresh});
export {baseCfg,unmountWebsiteSettings};
