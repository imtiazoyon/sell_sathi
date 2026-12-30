export function createStandaloneUi(state:{busy:boolean;toastTimer:number|undefined}){
const $ = (id:string) => document.getElementById(id);

const app = $('app')!;

const modal = $('modal') as HTMLDialogElement|null;

const modalBody = $('modalBody')!;

const esc = (s:unknown) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      } as Record<string,string>)[c],
  );

const money = (n:unknown) => '৳' + Number(n).toLocaleString('en-BD');

const pretty = (s:unknown) =>
  String(s)
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

const cleanError=(e:unknown)=>e instanceof Error?e.message||'Please try again.':e&&typeof e==='object'&&typeof (e as Record<string,unknown>).message==='string'?String((e as Record<string,unknown>).message):'Please try again.';

function toast(s:string) {
  $('toast')!.textContent = s;
  $('toast')!.hidden = false;
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => ($('toast')!.hidden = true), 5200);
}

function run(fn:()=>unknown) {
  if (state.busy) return;
  state.busy = true;
  document.body.setAttribute('aria-busy', 'true');
  return Promise.resolve()
    .then(fn)
    .catch((e) => toast(cleanError(e)))
    .finally(() => {
      state.busy = false;
      document.body.removeAttribute('aria-busy');
    });
}

let modalCleanup:(()=>void)|null=null;
function disposeModalContent(){const cleanup=modalCleanup;modalCleanup=null;if(cleanup)cleanup();}
function showModal(content:string,mount?:((host:HTMLElement)=>void|(()=>void))) {
  disposeModalContent();
  modalBody.innerHTML=content;
  if(!modal)throw Error("Dialog unavailable.");
  if(!modal.open)modal.showModal();
  if(mount)modalCleanup=mount(modalBody)||null;
}
function closeModal(){
  disposeModalContent();
  if(modal?.open)modal.close();
}
modal?.addEventListener('close',()=>{if(!modal.open)disposeModalContent()});


// The entry point registers the renderer once; feature modules need no circular imports.
let renderPage:(()=>unknown)|undefined;
function registerRenderer(fn:()=>unknown) {
  renderPage = fn;
}
function requestRender() {
  if (!renderPage) throw Error('Renderer has not been registered');
  return renderPage();
}

return {$,app,modal,modalBody,esc,money,pretty,cleanError,toast,run,showModal,closeModal,registerRenderer,requestRender};
}
