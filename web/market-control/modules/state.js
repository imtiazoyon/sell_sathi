import {STORE} from './config.js';
import {createStandaloneState} from '../../modules/controller/typed/standalone-state-runtime.js';
export const {state,persist}=createStandaloneState({key:STORE,storage:()=>sessionStorage});
