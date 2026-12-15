import axios from "axios";
import {nexoraApi} from "./endpoint";
export const key="nexora.owner.session";
const api=axios.create({baseURL:nexoraApi+"/admin/users",timeout:15000});
api.interceptors.request.use(config=>{
 const token=sessionStorage.getItem(key);
 if(token&&config.url!=="/login")config.headers.Authorization="Bearer "+token;
 return config;
});
api.interceptors.response.use(res=>res,error=>{
 if(error.response?.status===401&&error.config?.url!=="/login"){
  sessionStorage.removeItem(key);window.location.replace("/admin/login");
 }
 return Promise.reject(error);
});
export default api;
