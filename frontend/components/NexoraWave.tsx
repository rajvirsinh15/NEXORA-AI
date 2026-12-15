export default function NexoraWave(){
 return <svg aria-hidden="true" viewBox="0 0 440 230" className="nx-wave">
 <defs><linearGradient id="flow"><stop stopColor="#9d90ff"/><stop offset=".52" stopColor="#fff"/><stop offset="1" stopColor="#6fffe2"/></linearGradient></defs>
 {Array.from({length:31},(_,i)=><path key={i} d={`M -8 ${60+i*4} C 100 ${-100+i*12} 145 ${320-i*8} 230 ${128-i*2} S 350 ${-55+i*11} 448 ${130-i*2}`} stroke="url(#flow)" fill="none" strokeWidth={i%6===0?1.6:.9} opacity={.35+i/60}/>)}
 </svg>
}
