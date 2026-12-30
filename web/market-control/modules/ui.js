import {state} from './state.js';
import {createStandaloneUi} from '../../modules/controller/typed/standalone-ui-runtime.js';
export const {$,app,modal,modalBody,esc,money,pretty,cleanError,toast,run,showModal,closeModal,registerRenderer,requestRender}=createStandaloneUi(state);
