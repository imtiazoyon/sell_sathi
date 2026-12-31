// Private owner-only Finance route. The SQL report remains authoritative.
// Report, selection and retry keys exist only in this scoped view's memory.
import {rpc} from '../../../market-control/modules/api.js';
import {state as MarketState} from '../../../market-control/modules/state.js';
import {session,accountGeneration} from '../../../market-control/modules/account-session.js';
import {activeStore,storeGeneration,primaryStore} from '../../../market-control/modules/config.js';
import {binding} from '../../../market-control/modules/main-owner.js';
import {subject} from '../../../market-control/modules/auth-storage.js';
import {controllerState} from '../../controller/state.js';
import {decodeFinance,financePeriod,costRequest,costReceipt,expenseRequest,expenseReceipt,expenseVoidReceipt,paintFinance,unmountFinanceView} from '../../controller/typed/finance-react.js';
import {createFinanceRuntime} from '../../controller/typed/controller-finance-runtime.js';
export const {resetFinance,loadFinance,financeView,mountFinanceView,changeFinance,financeClick,financeSubmit}=createFinanceRuntime({rpc,MarketState,session:()=>session,generation:()=>accountGeneration,activeStore,storeGeneration,primaryStore,binding,subject,controllerState,decodeFinance,financePeriod,costRequest,costReceipt,expenseRequest,expenseReceipt,expenseVoidReceipt,paintFinance,unmountFinanceView});
export {unmountFinanceView};
