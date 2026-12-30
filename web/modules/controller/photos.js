import {BASE,KEY} from './config.js';
import {access} from './session.js';
import {controllerState} from './state.js';
import {createPhotoRuntime} from './typed/controller-photos-runtime.js';
export {PHOTO_BUCKET,photoPath,jpegPhoto} from './typed/controller-photos-runtime.js';
const photos=createPhotoRuntime({base:BASE,key:KEY,shop:()=>controllerState.shop?.id??null,token:()=>controllerState.session?.access_token??null,access:()=>access(),fetcher:(...args)=>fetch(...args),content:()=>document.getElementById('content')});
export const {clearPhotos,photoEndpoint,uploadPhoto,loadPhotos}=photos;
