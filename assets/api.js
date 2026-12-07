/* CodeQuest API client (talks to api/index.php) */
const API={
  csrf:'', base:'api/index.php?r=',
  async call(route,{method='GET',data,form,params}={}){
    let url=this.base+route; if(params) url+='&'+new URLSearchParams(params);
    const opt={method,headers:{},credentials:'same-origin'};
    if(this.csrf) opt.headers['X-CSRF-Token']=this.csrf;
    if(form) opt.body=form;
    else if(data!==undefined){opt.headers['Content-Type']='application/json';opt.body=JSON.stringify(data)}
    let res; try{res=await fetch(url,opt)}catch(e){throw new Error('Cannot reach the server. Check that Apache and MySQL are running.')}
    let j=null; try{j=await res.json()}catch(e){}
    if(j&&j.csrf) this.csrf=j.csrf;
    if(!res.ok){
      const err=new Error((j&&j.error)||('Server error ('+res.status+')')); err.status=res.status;
      if(res.status===401&&document.body.dataset.page!=='login') location.href='index.html';
      throw err;
    }
    return j;
  },
  get(r,params){return this.call(r,{params})},
  post(r,data){return this.call(r,{method:'POST',data:data||{}})},
  upload(r,form){return this.call(r,{method:'POST',form})},
  async me(){const j=await this.call('auth/me');this.csrf=j.csrf;return j}
};
