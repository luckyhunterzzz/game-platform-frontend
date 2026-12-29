export function scannerBusy(reason: unknown) {
  return reason instanceof Error && 'status' in reason && reason.status===503 && reason.message==='SCANNER_BUSY';
}

export async function retryScan<T>(run:()=>Promise<T>, signal:AbortSignal, waiting?:(attempt:number)=>void) {
  for (let attempt=0;;attempt++) {
    signal.throwIfAborted();
    try { return await run(); }
    catch (reason) {
      if (!scannerBusy(reason) || attempt>=3) throw reason;
      signal.throwIfAborted();
      waiting?.(attempt+1);
      await new Promise<void>((resolve,reject)=>{
        const cancel=()=>{clearTimeout(timer);reject(signal.reason);};
        const timer=setTimeout(()=>{
          signal.removeEventListener('abort',cancel);
          resolve();
        },1500*2**attempt+Math.random()*750);
        signal.addEventListener('abort',cancel,{once:true});
      });
      waiting?.(0);
    }
  }
}
