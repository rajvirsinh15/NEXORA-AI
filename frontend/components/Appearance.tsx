"use client";
import {useEffect,useState} from "react";
import {Sun,Moon} from "lucide-react";
export default function Appearance(){
 const [night,setNight]=useState(false);
 useEffect(()=>{try{const value=localStorage.getItem("nexora-theme")==="dark";setNight(value);document.documentElement.dataset.nexora=value?"dark":"light"}catch{}},[]);
 const label=night?"Use light mode":"Use dark mode";
 return <button type="button" title={label} aria-label={label} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200" onClick={()=>{
  const next=night?"light":"dark";document.documentElement.dataset.nexora=next;setNight(!night);try{localStorage.setItem("nexora-theme",next)}catch{}
 }}>{night?<Sun size={17}/>:<Moon size={17}/>}</button>
}
