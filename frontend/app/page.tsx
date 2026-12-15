"use client";
import {useEffect} from "react";
export default function Page(){
 useEffect(()=>{
  const token=localStorage.getItem("token");
  window.location.replace(token?"/dashboard":"/login");
 },[]);
 return null;
}
