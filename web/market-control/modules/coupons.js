// Sample coupons: only the server can quote or apply a discount. No payment gateway.
import {state} from './state.js';
import {rpc} from './api.js';
import {esc,money,run,toast} from './ui.js';
import {orderScope} from './orders.js';
import {parseRows,prepareCoupon,validReceipt,sameDraft,paintCoupons,unmountCoupons} from '../../modules/controller/typed/admin-coupons-react.js';

import {createStandaloneCoupons} from '../../modules/controller/typed/standalone-coupons-runtime.js';
export const {checkoutCouponDiscount,checkoutCouponMarkup,updateCouponSummary,checkoutCouponParams,clearCheckoutCoupon,handleCouponInput,resetCouponState,clearCouponState,unmountCouponAdmin,couponAdminView,mountCouponAdmin,handleCouponClick,handleCouponSubmit}=createStandaloneCoupons({state,rpc,esc,money,run,toast,orderScope,parseRows,prepareCoupon,validReceipt,sameDraft,paintCoupons,unmountCoupons});
