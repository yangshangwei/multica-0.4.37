const {app,BrowserWindow}=require('electron');
app.setPath('userData',process.env.TIMELINE_PREVIEW_PROFILE);
app.whenReady().then(()=>{
  const window=new BrowserWindow({width:1180,height:1000,show:true,webPreferences:{contextIsolation:true,nodeIntegration:false,sandbox:true}});
  window.loadURL(process.env.TIMELINE_PREVIEW_URL);
});
app.on('window-all-closed',()=>app.quit());
