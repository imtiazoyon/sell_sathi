// Standalone admin product views use React and the shared strict catalog model.
import {state} from './state.js';
import {showModal,run,closeModal,toast,requestRender,modal} from './ui.js';
import {mutate,refresh,rpc} from './api.js';
import {activeStore,storeGeneration} from './config.js';
import {session,accountGeneration} from './account-session.js';
import {binding} from './main-owner.js';
import {createStandaloneEditor,displayProduct,displayProducts,findProduct,sameRevision,photo,safeImg,variantLabel,paintStandaloneForm,paintStandaloneDetail,unmountProductModal} from '../../modules/controller/typed/standalone-catalog-react.js';
import {standaloneScope} from '../../modules/controller/typed/standalone-orders-runtime.js';
import {createStandaloneProducts} from '../../modules/controller/typed/standalone-products-runtime.js';
const context=()=>standaloneScope({state,session:()=>session,activeStore,storeGeneration,accountGeneration:()=>accountGeneration,binding});
export const {product,detail,productForm,resetProductEditor,handleProductsClick,handleProductsSubmit}=createStandaloneProducts({state,context,modal,showModal,closeModal,run,toast,requestRender,mutate,refresh,rpc,createStandaloneEditor,displayProduct,displayProducts,findProduct,sameRevision,photo,paintStandaloneForm,paintStandaloneDetail,unmountProductModal});
export {safeImg,photo,variantLabel};
