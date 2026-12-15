"use client";
import {useParams} from "next/navigation";
import WorkspaceShell from "@/components/WorkspaceShell";
import {Chat} from "@/components/NexoraChat";
export default function Page(){
 const {id}=useParams<{id:string}>();
 return <WorkspaceShell title="Ask Nexora" eyebrow="Dataset assistant" datasetId={Number(id)}><Chat key={id} id={id}/></WorkspaceShell>;
}
