// Main own-shop views remain separate from the connected Market.
import {controllerState} from './state.js';
import {subject} from '../../market-control/modules/auth-storage.js';
import {idOf,productsFor,ordersFor,productRevision,orderRevision,productPayload,orderPayload,actionAllowed,paintOwnShop,unmountOwnShop} from './typed/own-shop-react.js';
import {createLocalDataRuntime} from './typed/local-data-runtime.js';
export const {localProducts,localOrders,localScope,findLocalProduct,mountOwnShop,prepareLocalProduct,prepareLocalOrder,prepareLocalOrderAction}=createLocalDataRuntime({controllerState,subject,idOf,productsFor,ordersFor,productRevision,orderRevision,productPayload,orderPayload,actionAllowed,paintOwnShop});
export {unmountOwnShop,idOf};
