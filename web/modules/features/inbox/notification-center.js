import {activeStore} from '../../../market-control/modules/config.js';
import {binding} from '../../../market-control/modules/main-owner.js';
import {syncAccountSession} from '../../../market-control/modules/account-session.js';
import {rpc} from '../../../market-control/modules/api.js';
import {createNotificationCenter} from '../../controller/typed/notification-center-runtime.js';
export const NotificationCenter=createNotificationCenter({activeStore,binding,syncAccountSession,rpc});
