import {expect,type Page,type Dialog} from '@playwright/test';

/** Use the visible SPA navigation, including M4's explicit mobile overflow menu. */
export async function navigateArea(page:Page,name:string){
 const mobile=page.getByRole('navigation',{name:'Navegação no celular',exact:true});
 if(await mobile.isVisible()){
  const primary=mobile.getByRole('link',{name,exact:true});
  if(await primary.count()){await primary.click();return;}
  const more=page.locator('.mobile-more');
  if(await more.getAttribute('open')===null)await more.locator('summary').click();
  const areas=page.getByRole('navigation',{name:'Outras áreas no celular',exact:true});
  await expect(areas).toBeVisible();await areas.getByRole('link',{name,exact:true}).click();
 }else await page.getByRole('navigation',{name:'Navegação principal',exact:true}).getByRole('link',{name,exact:true}).click();
}

/** Explicit user override of M4's best-effort beforeunload warning. */
export async function forceReload(page:Page){
 const accept=(dialog:Dialog)=>{expect(dialog.type()).toBe('beforeunload');void dialog.accept();};
 page.on('dialog',accept);
 try{await page.reload();}finally{page.off('dialog',accept);}
}
