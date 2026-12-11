import{advancePlayback}from'./playback-clock';
import{openingView}from'./opening-view';
import{teachingWording as motionWording}from'./teaching-wording';
import{forwardRef,useEffect,useLayoutEffect,useImperativeHandle,useRef,useState}from'react';
import{Group,Quaternion}from'three';
import{DEFAULT_PALETTE}from'../core/cube';
import type{ExplainableSubstage}from'../core/cfop-case-matcher';
import type{DemonstratorHandle,FormulaRecord}from'../demonstrator/types';
import type{TeachingStageProps as BaseProps}from'../demonstrator/TeachingStage';
import type{RestoreSource}from'../wuji-solve-v1/input';
import type{CubeFocusMode}from'../scene/cube-model';
import type{FingerProgram}from'../scene/finger-program';
import{sourceBoundary}from'../scene/playback-boundary';
import{WujiSampleView}from'../wuji-samples/view';
export type StageLoopMode='off'|'group'|'step'|'all';
export type StageFollowMode='off'|'step'|'group';
export type StagePlaybackMode='teaching'|'competition';
export type StageOrthoCut='off'|'front'|'top'|'side';
export interface StageRestoreSource extends RestoreSource{competitionProgram?:FingerProgram;substages?:ExplainableSubstage[];}
interface TeachingStageProps extends BaseProps{personal:boolean;restore:StageRestoreSource|null;onView?:(view:'solver'|'side'|'back')=>void;loopMode?:StageLoopMode;followMode?:StageFollowMode;focusTarget?:boolean;autoCamera?:boolean;playbackMode?:StagePlaybackMode;heroMode?:boolean;autoPlay?:boolean;xrayMode?:boolean;explodedAmount?:number;orthoCut?:StageOrthoCut;}
type Source=Pick<FormulaRecord,'id'|'steps'|'groups'|'initialState'>;
class PaletteView extends WujiSampleView{}
const cfopAvailabilityCache=new Map<string,boolean>();
let cfopStagePromise:Promise<typeof import('./cfop-stage-loader')>|null=null;
const loadCfopStage=()=>cfopStagePromise??=(import('./cfop-stage-loader'));
let cadencePromise:Promise<typeof import('../scene/finger-cadence')>|null=null;
const loadCadence=()=>cadencePromise??=(import('../scene/finger-cadence'));
let matcherPromise:Promise<typeof import('../core/cfop-case-matcher')>|null=null;
const loadMatcher=()=>matcherPromise??=(import('../core/cfop-case-matcher'));
interface Runtime extends DemonstratorHandle{select(f:FormulaRecord,personal:boolean,restore:StageRestoreSource|null):void;ghost(v:boolean):void;setFocusEnabled(enabled:boolean):void;setAutoCamera(v:boolean):void;setPlaybackMode(mode:StagePlaybackMode):void;setHeroMode(hero:boolean,autoPlay:boolean):void;setXrayMode(enabled:boolean):void;setExploded(amount:number):void;setOrthoCut(cut:StageOrthoCut):void;dispose():void;setPlaybackOptions(speed:number,loopGroup:number|null,loopMode?:StageLoopMode,followMode?:StageFollowMode):void;}
const fingerNames=['','拇指','食指','中指','无名指','小指'];
const phaseNames:Record<string,string>={TRANSFER:'换握',CONTACT:'接触',TURN:'转层',RELEASE:'释放',HOLD:'稳持',APPROACH:'接近',PREPARE:'准备'};
const TeachingStage=forwardRef<DemonstratorHandle,TeachingStageProps>(function NewHandStage(props,ref){
 const host=useRef<HTMLDivElement>(null),runtime=useRef<Runtime|null>(null),latest=useRef(props);latest.current=props;
 const[ready,setReady]=useState(false),[failure,setFailure]=useState(''),[stageAvailable,setStageAvailable]=useState(true);
 useImperativeHandle(ref,()=>({play:()=>runtime.current?.play(),pause:()=>runtime.current?.pause(),seek:i=>runtime.current?.seek(i),seekTime:t=>runtime.current?.seekTime?.(t),resetView:()=>runtime.current?.resetView(),setView:v=>runtime.current?.setView(v)}),[]);
 useEffect(()=>{
  const element=host.current;if(!element)return;
  let view:PaletteView;
  try{view=new PaletteView(element);view.renderer.domElement.style.width='100%';view.renderer.domElement.style.height='100%';}catch{const error='这台设备暂时无法显示三维画面。识别图与原表仍可查看。';setFailure(error);latest.current.onStatus({ready:false,playing:false,completed:0,active:0,phase:'三维不可用',finger:'',instruction:'',error});return;}
  let selected:Source=latest.current.formula,selectedStage=latest.current.formula.case.stage,personal=false,empty=false,sourceKey="",baseProgram:FingerProgram|undefined,program:FingerProgram|undefined,states:string[]=[],personalSubstages:ExplainableSubstage[]=[],focusEnabled=!!latest.current.focusTarget,currentPlaybackMode:StagePlaybackMode=latest.current.playbackMode??'teaching',heroModeNow=!!latest.current.heroMode,autoPlayNow=!!latest.current.autoPlay,xrayModeNow=!!latest.current.xrayMode,orthoCutNow:StageOrthoCut=latest.current.orthoCut??'off',time=0,playing=false,loaded=false,disposed=false,dirty=true,last=performance.now(),frameId=0,generation=0,renderCount=0,lastEmit=0,error='',viewName:'solver'|'side'|'back'='solver',lastFitAspect=-1,fittedFront=false,fittedLeft=false,fittedForwardTop=false,fittedMiddleWhole=false,fittedMiddleTip=false,fittedRing=false,fittedLower=false,fittedBack:false|'upper'|'lower'=false;
  let playbackSpeed=latest.current.speed,playbackLoop:number|null=null,playbackLoopMode:StageLoopMode=latest.current.loopMode??'off',playbackFollowMode:StageFollowMode=latest.current.followMode??'off',autoCamera=!!latest.current.autoCamera,lastAutoStep=-1,loopCycles=0,lastDelta=0,stopTarget:number|null=null,heroSolidArmed=false;
  const competitionCache=new Map<string,FingerProgram>();
  const getCachedCompetition=(src:FingerProgram|undefined,key:string,own:boolean,precompiled?:FingerProgram):FingerProgram|undefined=>{
   if(!src)return undefined;
   const cKey=`${own?'personal':'cfop'}:${key}`;
   if(precompiled){competitionCache.set(cKey,precompiled);return precompiled;}
   return competitionCache.get(cKey);
  };
  const cache=new Map<string,{key:string,time:number,view:'solver'|'side'|'back',camera:number[],target:number[],fov:number,loop:number|null}>();
  const available=()=>!empty&&(personal||(cfopAvailabilityCache.get(selected.id)??true));
  const canPlay=()=>loaded&&!!program&&!error&&available();
  const currentFrame=()=>program?.sample(time);
  const emit=(force=false)=>{
   if(disposed||(!force&&performance.now()-lastEmit<70))return;lastEmit=performance.now();
   const f=currentFrame(),n=selected.steps.length,active=f?Math.min(f.index,n):0,availableNow=available(),ok=canPlay();setReady(ok);setFailure(error);
   const digit=f?.activeFinger,side=f?.active==='left'?'左':'右';
   const boundaries=program?program.steps.map(s=>s.start):[];
   latest.current.onStatus({ready:ok,playing:ok&&playing,completed:active,active,phase:error?'暂不可播放':empty?'等待录入':!availableNow?'演示校准中':!loaded?'准备动作':phaseNames[f?.stage??'']??'准备',stageCode:f?.stage??'HOLD',time,duration:program?.duration??0,stepBoundaries:boundaries,instruction:empty?'拍摄或导入六个面，再生成真实复原演示。':!availableNow?'可先查看识别图、拿法与原表公式。':f?motionWording(f.phase,program?.steps[f.index]?.move)+(selected.steps[f.index]?.hint?.finger==='thumb'&&selected.steps[f.index]?.move.notation==='U'?' · 背面视角看后侧。':selected.steps[f.index]?.hint?.finger==='thumb'&&selected.steps[f.index]?.move.notation==='F'?' · 侧面视角看上侧。':selected.steps[f.index]?.move.notation==='M'?' · 接触时切侧面看末节近景。':selected.steps[f.index]?.move.kind==='wide'&&['B','D'].includes(selected.steps[f.index].move.face)?' · 当前步骤切侧面看末节与释放。':selected.steps[f.index]?.hint?.finger==='ring'&&selected.steps[f.index]?.move.face==='F'?' · 当前步骤切侧面看下侧。':''):'正在载入早期机械手',finger:f?.active?side+'手'+(digit?fingerNames[digit]:f?.stage==='TURN'?'转腕':'换握'):'',...(error?{error}:{})});
  };
  const handsVisible=(show:boolean)=>{for(const child of view.scene.children)if(child instanceof Group&&child!==view.cube.root)child.visible=show;};
  const fit=()=>{
   if(fittedFront||fittedLeft||fittedForwardTop||fittedMiddleWhole||fittedMiddleTip||fittedRing||fittedLower||fittedBack){
    const wideThumb=program?.segments.some(s=>s.stage==='TURN'&&s.finger===1&&s.active==='right'&&program!.steps[s.index].move.kind==='wide'&&program!.steps[s.index].move.face==='F');
    const [minimum,vertical,horizontal]=fittedMiddleWhole?[36,.23,.29]:fittedMiddleTip?[39,.291593,.275037]:fittedBack?(fittedBack==='upper'?[49,.339090,.388091]:[46,.338462,.359714]):fittedLower?[44,.333107,.342451]:fittedRing?[43,.280172,.331598]:fittedForwardTop?[44,.302,.335]:fittedLeft?[42,.294405,.321447]:[47,.343,wideThumb?.407:.372];
    const fov=Math.max(minimum,2*Math.atan(Math.max(vertical,horizontal/view.camera.aspect))*180/Math.PI+6);if(Math.abs(fov-view.camera.fov)>1e-6){view.camera.fov=fov;view.camera.updateProjectionMatrix();}
   }
  };
  const fitNormal=()=>{
   const aspect=element.clientWidth>0&&element.clientHeight>0?element.clientWidth/element.clientHeight:(view.camera.aspect||1);
   if(Math.abs(aspect-view.camera.aspect)>1e-4){view.camera.aspect=aspect;view.camera.updateProjectionMatrix();}
   if(orthoCutNow!=='off'){view.setOrthoCut(orthoCutNow);return;}
   if(fittedFront||fittedLeft||fittedForwardTop||fittedMiddleWhole||fittedMiddleTip||fittedRing||fittedLower||fittedBack){fit();return;}
   // Fit the hand/cube workspace only on a real resize or preset change.
   // User orbit/zoom and document scrolling keep their camera unchanged.
   const portraitHero=heroModeNow&&aspect<.9&&viewName==='solver';
   const portraitNarrow=!heroModeNow&&aspect<.72&&viewName==='solver';
   if(portraitHero||portraitNarrow){
    if(Math.abs(aspect-lastFitAspect)>1e-3){
     lastFitAspect=aspect;
     if(portraitHero){
      // Phone portrait used to back the camera up until a 0.72-wide arm span
      // fit the width. On 390×844 at the 5.00s solve pose that left the hands
      // and cube at about 27% of the height. Moving in to 0.9, and raising the
      // look target, puts that cluster near 43% of the height and back in the
      // vertical middle. Motion data is untouched.
      const portraitFov=33;
      const requiredDistance=.9;
      const look=view.camera.position.clone().set(.04,.28,.52).setLength(requiredDistance);
      const anchorY=.315;
      // Raise the look target so the closer portrait framing sits in the middle
      // of the screen instead of crowding the top switches.
      view.camera.position.set(look.x,anchorY+look.y,look.z);
      view.controls.target.set(0,anchorY+.08,0);
      view.camera.fov=portraitFov;
      view.camera.updateProjectionMatrix();
      view.controls.update();
     }else{
      const clampedAspect=Math.max(.38,aspect);
      const portraitFov=36;
      const targetSpan=.44;
      const baseDistance=.719;
      const requiredDistance=Math.max(baseDistance,targetSpan/(2*Math.tan((portraitFov*Math.PI)/360)*clampedAspect));
      const offset=view.camera.position.clone().sub(view.controls.target);
      if(offset.lengthSq()<1e-8)offset.set(.04,.28,.52);
      offset.setLength(requiredDistance);
      view.camera.position.copy(view.controls.target).add(offset);
      view.camera.fov=portraitFov;
      view.camera.updateProjectionMatrix();
      view.controls.update();
     }
    }
    return;
   }
   if(lastFitAspect>0&&lastFitAspect<.9&&aspect>=.9&&viewName==='solver'){
    lastFitAspect=aspect;
    if(heroModeNow){view.camera.position.set(.09,.65,.50);view.controls.target.set(0,.35,0);}
    else{view.camera.position.set(.145,.605,.36);view.controls.target.set(0,.355,0);}
    view.controls.update();
   }else{
    lastFitAspect=aspect;
   }
   const distance=view.camera.position.distanceTo(view.controls.target);
   const span=heroModeNow?.32:.28;
   view.camera.fov=Math.max(34,2*Math.atan(span/(2*distance*aspect))*180/Math.PI);
   view.camera.updateProjectionMatrix();
  };
  const applyView=(name:'solver'|'side'|'back')=>{
   viewName=name;lastFitAspect=-1;fittedFront=false;fittedLeft=false;fittedForwardTop=false;fittedMiddleWhole=false;fittedMiddleTip=false;fittedRing=false;fittedLower=false;fittedBack=false;view.camera.fov=36;view.camera.updateProjectionMatrix();view.reset(name==='solver'?'front':name==='back'?'rear':'side');
   const aspect=element.clientWidth>0&&element.clientHeight>0?element.clientWidth/element.clientHeight:(view.camera.aspect||1);
   if(name==='solver'){
    if(heroModeNow){
     if(aspect<.9){view.camera.position.set(.04,.595,.52);view.controls.target.set(0,.315,0);}
     else{view.camera.position.set(.09,.65,.50);view.controls.target.set(0,.35,0);}
    }else{
     view.camera.position.set(.145,.605,.36);view.controls.target.set(0,.355,0);
    }
    view.controls.update();
   }
   if(name==='back'){view.camera.position.set(.16,.49,-.34);view.controls.target.set(0,.355,0);view.controls.update();}
   if(name==='back'&&selected.steps.some(s=>s.move.kind==='slice'||s.move.face==='D')){view.camera.position.set(.16,.22,-.32);view.controls.target.set(0,.33,0);view.controls.update();}
   if(name==='back'&&program?.steps.some(s=>s.move.kind==='slice'&&s.move.notation==='M')){fittedMiddleWhole=true;view.camera.position.set(.10,.24,-.34);view.controls.target.set(0,.33,0);view.controls.update();}
   if(name==='side'&&program?.segments.some(s=>s.stage==='TURN'&&s.finger===1&&s.active==='right'&&["F'","f'"].includes(program!.steps[s.index].move.notation))){fittedFront=true;view.camera.position.set(.10,.06,.12);view.controls.target.set(.01944,.34411,-.00487);view.controls.update();fit();}
   if(name==='side'&&program?.segments.some(s=>s.stage==='TURN'&&s.finger===2&&s.active==='left'&&["F'","f'"].includes(program!.steps[s.index].move.notation))){fittedFront=false;fittedLeft=true;view.camera.position.set(-.12,.62,.16);view.controls.target.set(-.01332625848337611,.3385671279823719,-.006782047651280071);view.controls.update();fit();}
   const forwardThumb=program?.segments.some(s=>s.stage==='TURN'&&s.finger===1&&s.active==='right'&&program!.steps[s.index].move.notation==='F');
   if(name==='side'&&forwardThumb&&program!.steps[Math.min(currentFrame()?.index??0,program!.steps.length-1)]?.move.notation==='F'){fittedFront=false;fittedLeft=false;fittedForwardTop=true;view.camera.position.set(.12,.62,.16);view.controls.target.set(.017381142192165605,.3370667676544447,-.006787757514487458);view.controls.update();fit();}
   const step=Math.min(currentFrame()?.index??0,selected.steps.length-1),move=program?.steps[step]?.move,turn=program?.segments.find(s=>s.index===step&&s.stage==='TURN');
   if(name==='side'&&turn?.active==='right'&&turn.finger===4&&move?.notation==='M'){fittedFront=false;fittedLeft=false;fittedForwardTop=false;fittedMiddleTip=true;view.camera.position.set(.21650635094610965,.55,-.12500000000000003);view.controls.target.set(.00298340502464242,.3370872043189616,.000204205202151975);view.controls.update();}
   if(name==='side'&&turn?.active==='right'&&turn.finger===4&&move?.face==='F'&&move.turns===3){fittedFront=false;fittedLeft=false;fittedForwardTop=false;fittedRing=true;view.camera.position.set(.16,.08,.18);view.controls.target.set(.0187048683065,.3403295068445,-.0145873418951);view.controls.update();}
   if(name==='side'&&turn?.active==='left'&&move?.kind==='wide'&&move.face==='D'){fittedFront=false;fittedLeft=false;fittedForwardTop=false;fittedLower=false;if(turn.finger===2)view.camera.position.set(-.21650635094610965,.10,.12500000000000003);else view.camera.position.set(.16,.22,-.32);view.controls.target.set(0,.33,0);view.controls.update();}
   if(name==='side'&&turn?.active==='right'&&(move?.kind==='wide'||personal)&&move?.face==='B'){const upper=turn.finger===1;fittedFront=false;fittedLeft=false;fittedForwardTop=false;fittedBack=upper?'upper':'lower';view.camera.position.set(.16,upper?.60:.08,-.18);view.controls.target.set(upper?.0383357503254:.0336320658518,upper?.327630860816:.354729071080,upper?.011344878090:.004810937779);view.controls.update();}
   if(personal&&name==='side'&&move?.face==='F'&&turn?.active==='right'){
    fittedFront=false;fittedLeft=false;fittedForwardTop=false;fittedMiddleWhole=false;fittedMiddleTip=false;fittedRing=false;fittedLower=false;fittedBack=false;
    if(turn.finger===1){fittedFront=true;view.camera.position.set(.10,.06,.12);view.controls.target.set(.01944,.34411,-.00487);}
    else{fittedForwardTop=true;view.camera.position.set(.12,.62,.16);view.controls.target.set(.017381142192165605,.3370667676544447,-.006787757514487458);}view.controls.update();
   }
   if(personal&&name==='side'&&move?.face==='D'){view.camera.position.set(.16,.22,-.32);view.controls.target.set(0,.33,0);view.controls.update();}
   if(personal&&name==='side'&&move?.face==='U'){view.camera.position.set(.16,.49,-.34);view.controls.target.set(0,.355,0);view.controls.update();}
   fitNormal();dirty=true;wake();latest.current.onView?.(name);
  };
  const resolveFocusMode=(stepIdx:number):CubeFocusMode=>{
   if(!focusEnabled)return'off';
   if(!personal)return selectedStage==='F2L'?'f2l-fr':selectedStage==='OLL'?'oll':'pll';
   const sub=personalSubstages.find(s=>stepIdx>=s.start&&stepIdx<s.end)??personalSubstages.at(-1);
   if(!sub)return'f2l-fr';
   if(sub.phase==='cross')return'cross';
   if(sub.phase==='oll')return'oll';
   if(sub.phase==='pll')return'pll';
   return sub.slot==='FL'?'f2l-fl':sub.slot==='BR'?'f2l-br':sub.slot==='BL'?'f2l-bl':'f2l-fr';
  };
  const draw=()=>{
   const f=currentFrame();if(orthoCutNow==='off')fit();else view.setOrthoCut(orthoCutNow);handsVisible(canPlay());
   const stepIdx=f?Math.min(f.index,selected.steps.length):0;
   view.focusMode=resolveFocusMode(Math.min(stepIdx,Math.max(0,selected.steps.length-1)));
   if(f&&loaded&&program){const i=Math.min(f.index,program.steps.length);view.update(f,states[i],f.complete?undefined:program.steps[i].move);}
   else view.cube.update(selected.initialState,view.palette,new Quaternion(),undefined,0,view.focusMode);
   view.cube.root.visible=!empty;view.render();renderCount++;
   element.dataset.mode=personal?'personal':'cfop';element.dataset.playbackMode=currentPlaybackMode;element.dataset.heroMode=String(heroModeNow);element.dataset.xrayMode=String(xrayModeNow);element.dataset.orthoCut=orthoCutNow;element.dataset.sourceKey=sourceKey;element.dataset.palette=JSON.stringify(view.palette);element.dataset.focusMode=view.focusMode;element.dataset.focusedStickers=JSON.stringify(view.cube.getFocusedStickerIndices());element.dataset.duration=String(program?.duration??0);element.dataset.time=String(time);element.dataset.speed=String(currentPlaybackMode==='competition'?1:playbackSpeed);element.dataset.loopCycles=String(loopCycles);element.dataset.lastDelta=String(lastDelta);element.dataset.view=viewName;element.dataset.formula=selected.id;element.dataset.step=String(stepIdx);element.dataset.state=f?states[Math.min(f.index,states.length-1)]:selected.initialState;element.dataset.angle=String(f?.angle??0);element.dataset.phase=f?.stage??'CALIBRATING';element.dataset.playing=String(playing&&canPlay());element.dataset.availability=canPlay()?'available':available()?'loading':'calibrating';element.dataset.contexts='1';element.dataset.generation=String(generation);element.dataset.renderCount=String(renderCount);element.dataset.camera=JSON.stringify([...view.camera.matrixWorld.elements,...view.camera.projectionMatrix.elements]);
   if(f)element.dataset.pose=JSON.stringify(['left','right'].map(s=>{const p=f[s as 'left'|'right'];return[p.position.toArray(),p.quaternion.toArray(),p.joints];}));else delete element.dataset.pose;
   dirty=false;
  };
  const checkAutoCamera=()=>{
   if(!autoCamera||currentPlaybackMode==='competition'||heroModeNow||!program||!selected.steps.length)return;
   const f=currentFrame();if(!f||f.complete)return;
   const step=Math.min(f.index,selected.steps.length-1);
   if(step===lastAutoStep)return;
   lastAutoStep=step;
   const s=selected.steps[step],m=s?.move;
   if(!m)return;
   const targetView:'solver'|'side'|'back'=
    s.hint?.finger==='thumb'&&m.notation==='U'?'back':
    m.notation==='M'||m.notation==="M'"||(m.kind==='wide'&&['B','D'].includes(m.face))||m.face==='B'||m.face==='D'||(m.face==='F'&&(s.hint?.finger==='thumb'||s.hint?.finger==='ring'||personal))?'side':
    personal?'solver':openingView(latest.current.formula);
   if(targetView!==viewName)applyView(targetView);
  };
  const activeLoopRange=()=>{
   if(!program)return undefined;
   if(heroModeNow&&program.duration>0)return{start:0,end:program.duration};
   if(playbackLoop!==null){
    const g=selected.groups.find(g=>g.index===playbackLoop);
    if(g&&g.end>g.start)return{start:sourceBoundary(program,g.start),end:sourceBoundary(program,g.end)};
   }
   if(playbackLoopMode==='step'&&selected.steps.length>0){
    const f=currentFrame(),idx=Math.min(f?.index??0,selected.steps.length-1);
    const s=sourceBoundary(program,idx),e=sourceBoundary(program,idx+1);
    if(e>s)return{start:s,end:e};
   }
   if(playbackLoopMode==='all'&&program.duration>0)return{start:0,end:program.duration};
   return undefined;
  };
  const computeStopTarget=()=>{
   if(!program||!selected.steps.length||activeLoopRange()||currentPlaybackMode==='competition'||heroModeNow)return null;
   const f=currentFrame(),idx=Math.min(f?.index??0,selected.steps.length-1);
   if(playbackFollowMode==='step'){
    return sourceBoundary(program,idx+1);
   }
   if(playbackFollowMode==='group'){
    const gIdx=selected.steps[idx]?.group??0;
    const g=selected.groups.find(g=>g.index===gIdx);
    return sourceBoundary(program,g?g.end:idx+1);
   }
   return null;
  };
  const advanceTo=(now:number)=>{
   const delta=Math.max(0,(now-last)/1000);last=now;lastDelta=delta;
   if(!playing||!program||!canPlay())return;
   const loopRange=activeLoopRange();
   const effectiveSpeed=currentPlaybackMode==='competition'?1:playbackSpeed;
   const next=advancePlayback(time,delta,effectiveSpeed,program.duration,loopRange,loopRange?null:stopTarget);
   time=next.time;playing=next.playing;if(!playing)stopTarget=null;loopCycles+=next.cycles;dirty=true;checkAutoCamera();emit(!playing||next.cycles>0);
  };
  function animate(now:number){
   frameId=0;
   if(disposed)return;
   // Shader setup for the first solid hero frame can stall the main thread.
   // Snap back to the opening pose the poster shows, and do not bill that stall
   // against the next frame, so the handoff does not skip ahead.
   let holdHeroClock=false;
   if(heroSolidArmed&&!xrayModeNow){heroSolidArmed=false;time=0;last=now;holdHeroClock=true;}
   advanceTo(now);
   if(dirty){try{draw();}catch{error='三维演示暂时中断，请重新加载后继续。';playing=false;dirty=false;emit(true);}}
   if(holdHeroClock)last=performance.now();
   if(playing||dirty)frameId=requestAnimationFrame(animate);
  }
  const wake=()=>{if(!disposed&&!frameId){last=performance.now();frameId=requestAnimationFrame(animate);}};
  const pause=()=>{advanceTo(performance.now());playing=false;stopTarget=null;dirty=true;wake();emit(true);};
  const change=()=>{dirty=true;wake();};view.controls.addEventListener('change',change);
  const resize=new ResizeObserver(()=>{fitNormal();dirty=true;wake();});resize.observe(element);
  const hidden=()=>{if(document.hidden)pause();};document.addEventListener('visibilitychange',hidden);window.addEventListener('axis:app-pause',pause);
  const contextLost=(e:Event)=>{e.preventDefault();error='三维画面暂时中断，请重新加载。原表资料仍保留。';pause();};view.renderer.domElement.addEventListener('webglcontextlost',contextLost);
  const controller:Runtime={
   select(f,own,restore){
    const key=own?(restore?.key??'empty'):f.id;if(sourceKey===key&&personal===own)return;
    if(sourceKey)cache.set(personal?'personal':'cfop',{key:sourceKey,time,view:viewName,camera:view.camera.position.toArray(),target:view.controls.target.toArray(),fov:view.camera.fov,loop:playbackLoop});
    const gen=++generation;personal=own;empty=own&&!restore;sourceKey=key;selected=own&&restore?restore:f;selectedStage=f.case.stage;view.palette=own&&restore?restore.palette:DEFAULT_PALETTE;
    view.cube.root.visible=false;time=0;playing=false;stopTarget=null;lastAutoStep=-1;playbackLoop=null;loopCycles=0;last=performance.now();baseProgram=undefined;program=undefined;states=[];personalSubstages=[];error='';handsVisible(false);dirty=true;
    const saved=cache.get(own?'personal':'cfop');applyView(own||heroModeNow?'solver':openingView(f));
    if(own&&restore){
     setStageAvailable(true);
     baseProgram=restore.program;states=[...restore.states];
     if(restore.substages){personalSubstages=restore.substages;}
     else{void loadMatcher().then(m=>{if(disposed||gen!==generation)return;personalSubstages=m.buildExplainableSubstages(restore.states,restore.steps.map(s=>s.move),restore.session.phases,restore.palette);dirty=true;wake();}).catch(()=>{});}
     if(currentPlaybackMode==='competition'){
      const cached=getCachedCompetition(baseProgram,key,true,restore.competitionProgram);
      if(cached){program=cached;}
      else{void loadCadence().then(mod=>{if(disposed||gen!==generation||currentPlaybackMode!=='competition'||!baseProgram)return;const comp=mod.compileCompetitionProgram(baseProgram,{personal:true});competitionCache.set(`personal:${key}`,comp);program=comp;if(autoPlayNow&&canPlay()){playing=true;last=performance.now();}dirty=true;wake();emit(true);}).catch(()=>{if(!disposed&&gen===generation){error='动作资料未能加载，已停止机械播放；输入资料保留。';dirty=true;emit(true);}});}
     }else{program=baseProgram;}
     if(!heroModeNow&&saved?.key===key){time=saved.time;playbackLoop=null;applyView(saved.view);view.camera.position.fromArray(saved.camera);view.controls.target.fromArray(saved.target);view.camera.fov=saved.fov;view.camera.updateProjectionMatrix();view.controls.update();}
     if(autoPlayNow&&canPlay()){playing=true;last=performance.now();}
    }else if(own){
     setStageAvailable(false);
    }else{
     const cachedAvail=cfopAvailabilityCache.get(f.id);if(cachedAvail!==undefined)setStageAvailable(cachedAvail);
     void loadCfopStage().then(async loader=>{
      if(disposed||gen!==generation)return;
      const res=await loader.loadCfopStageProgram(f);
      if(disposed||gen!==generation)return;
      cfopAvailabilityCache.set(f.id,res.available);setStageAvailable(res.available);
      if(!res.available){baseProgram=undefined;program=undefined;dirty=true;wake();emit(true);return;}
      baseProgram=res.baseProgram;states=res.states;
      if(currentPlaybackMode==='competition'){
       let comp=getCachedCompetition(baseProgram,key,false);
       if(!comp){const cadence=await loadCadence();if(disposed||gen!==generation)return;comp=cadence.compileCompetitionProgram(baseProgram!,{personal:false});competitionCache.set(`cfop:${key}`,comp);}
       program=currentPlaybackMode==='competition'?comp:baseProgram;
      }else{program=baseProgram;}
      applyView(heroModeNow?'solver':openingView(f));
      if(!heroModeNow&&saved?.key===key){time=saved.time;playbackLoop=null;applyView(saved.view);view.camera.position.fromArray(saved.camera);view.controls.target.fromArray(saved.target);view.camera.fov=saved.fov;view.camera.updateProjectionMatrix();view.controls.update();}
      if(autoPlayNow&&canPlay()){playing=true;last=performance.now();}
      dirty=true;wake();emit(true);
     }).catch(()=>{if(!disposed&&gen===generation){baseProgram=undefined;program=undefined;error='动作资料未能加载，已停止机械播放；输入资料保留。';dirty=true;emit(true);}});
    }
    wake();emit(true);
   },
   play(){if(!canPlay()||!program)return;const loopRange=activeLoopRange();if(loopRange&&(time<loopRange.start||time>=loopRange.end))time=loopRange.start;else if(time>=program.duration)time=0;stopTarget=computeStopTarget();playing=true;last=performance.now();checkAutoCamera();wake();emit(true);},
   pause,
   seek(i){if(!canPlay()||!program)return;playing=false;stopTarget=null;time=sourceBoundary(program,i);lastAutoStep=-1;checkAutoCamera();dirty=true;wake();emit(true);},
   seekTime(t){if(!canPlay()||!program)return;playing=false;stopTarget=null;time=Math.max(0,Math.min(program.duration,t));dirty=true;wake();emit(true);},
   setPlaybackOptions(speed,loopGroup,loopMode='off',followMode='off'){advanceTo(performance.now());playbackSpeed=speed;playbackLoop=loopGroup;playbackLoopMode=loopMode;playbackFollowMode=followMode;stopTarget=playing?computeStopTarget():null;dirty=true;wake();emit(true);},
   setPlaybackMode(mode){
    if(mode===currentPlaybackMode)return;
    advanceTo(performance.now());
    const gen=generation,oldProg=program,oldFrame=currentFrame(),curStep=oldFrame?oldFrame.index:0;
    const oldStart=oldProg?sourceBoundary(oldProg,curStep):0,oldEnd=oldProg?sourceBoundary(oldProg,curStep+1):0;
    const stepFrac=oldProg&&oldFrame?.complete?1:oldEnd>oldStart?Math.min(1,Math.max(0,(time-oldStart)/(oldEnd-oldStart))):0;
    currentPlaybackMode=mode;
    if(mode==='competition'){
     const cached=getCachedCompetition(baseProgram,sourceKey,personal);
     if(cached){program=cached;}
     else{
      program=baseProgram;
      if(baseProgram){
       void loadCadence().then(mod=>{
        if(disposed||gen!==generation||currentPlaybackMode!=='competition'||!baseProgram)return;
        const comp=mod.compileCompetitionProgram(baseProgram,{personal});
        competitionCache.set(`${personal?'personal':'cfop'}:${sourceKey}`,comp);
        program=comp;
        if(oldFrame?.complete||curStep>=comp.steps.length)time=comp.duration;
        else{const ns=sourceBoundary(comp,curStep),ne=sourceBoundary(comp,curStep+1);time=ns+stepFrac*Math.max(0,ne-ns);}
        dirty=true;wake();emit(true);
       }).catch(()=>{});
      }
     }
    }else{program=baseProgram;}
    if(program){
     if(oldFrame?.complete||curStep>=program.steps.length)time=program.duration;
     else{const ns=sourceBoundary(program,curStep),ne=sourceBoundary(program,curStep+1);time=ns+stepFrac*Math.max(0,ne-ns);}
    }else time=0;
    if(mode==='competition')stopTarget=null;
    dirty=true;wake();emit(true);
   },
   setHeroMode(hero,autoPlay){
    const changed=hero!==heroModeNow;
    heroModeNow=hero;autoPlayNow=autoPlay;
    view.setHeroStage(hero);
    if(changed){
     if(!hero){playing=false;time=0;stopTarget=null;}
     applyView(hero?'solver':personal?'solver':openingView(latest.current.formula));
    }
    if(autoPlay&&canPlay()&&!playing){playing=true;last=performance.now();}
    dirty=true;wake();emit(true);
   },
   setView:applyView,resetView(){applyView(viewName);},ghost(v){if(loaded)view.ghost(v);dirty=true;wake();},
   setFocusEnabled(v){focusEnabled=v;dirty=true;wake();},
   setAutoCamera(v){autoCamera=v;lastAutoStep=-1;if(v)checkAutoCamera();},
   setXrayMode(v){xrayModeNow=v;if(heroModeNow&&!v)heroSolidArmed=true;view.setXrayMode(v);dirty=true;wake();},
   setExploded(v){view.setExploded(v);dirty=true;wake();},
   setOrthoCut(v){const was=orthoCutNow;orthoCutNow=v;if(v!=='off')view.setOrthoCut(v);else if(was!=='off')applyView(viewName);dirty=true;wake();},
   dispose(){disposed=true;cancelAnimationFrame(frameId);frameId=0;resize.disconnect();view.controls.removeEventListener('change',change);document.removeEventListener('visibilitychange',hidden);window.removeEventListener('axis:app-pause',pause);view.renderer.domElement.removeEventListener('webglcontextlost',contextLost);view.dispose();view.renderer.forceContextLoss();view.renderer.domElement.remove();},
  };
  view.setHeroStage(heroModeNow);
  view.setXrayMode(xrayModeNow);
  view.setExploded(latest.current.explodedAmount??0);
  runtime.current=controller;controller.select(latest.current.formula,latest.current.personal,latest.current.restore);
  void view.load().then(()=>{if(disposed){view.dispose();return;}loaded=true;view.ghost(latest.current.ghostHands);view.setXrayMode(xrayModeNow);if(autoPlayNow&&canPlay()){playing=true;last=performance.now();}dirty=true;wake();emit(true);}).catch(()=>{if(!disposed){error='早期机械手资源未能载入，请重新加载。';pause();}});
  wake();return()=>{runtime.current=null;controller.dispose();};
 },[]);
 useLayoutEffect(()=>{runtime.current?.select(props.formula,props.personal,props.restore);},[props.formula,props.personal,props.restore]);
 useLayoutEffect(()=>{runtime.current?.setPlaybackOptions(props.speed,props.loopGroup,props.loopMode,props.followMode);},[props.speed,props.loopGroup,props.loopMode,props.followMode]);
 useLayoutEffect(()=>{runtime.current?.setPlaybackMode(props.playbackMode??'teaching');},[props.playbackMode]);
 useLayoutEffect(()=>{runtime.current?.setHeroMode(!!props.heroMode,!!props.autoPlay);},[props.heroMode,props.autoPlay]);
 useLayoutEffect(()=>{runtime.current?.setXrayMode(!!props.xrayMode);},[props.xrayMode]);
 useLayoutEffect(()=>{runtime.current?.setExploded(props.explodedAmount??0);},[props.explodedAmount]);
 useLayoutEffect(()=>{runtime.current?.setOrthoCut(props.orthoCut??'off');},[props.orthoCut]);
 useEffect(()=>{runtime.current?.ghost(props.ghostHands);},[props.ghostHands]);
 useEffect(()=>{runtime.current?.setFocusEnabled(!!props.focusTarget);},[props.focusTarget]);
 useEffect(()=>{runtime.current?.setAutoCamera(!!props.autoCamera);},[props.autoCamera]);
 return(
  <div ref={host} className="cfop-teaching-stage" style={{position:'absolute',inset:0,overflow:'hidden'}}>
   {!ready&&!failure&&(props.personal?(!!props.restore||!!props.heroMode):stageAvailable)&&(
    <div role="status" className="cfop-stage-message cfop-stage-preload" style={{position:'absolute',inset:0,display:'grid',placeItems:'center',pointerEvents:'none',color:'#b9ccd7'}}>
     <div className="cfop-preload-card">
      <div className="cfop-preload-emblem" aria-hidden="true">
       <span className="cfop-preload-ring"/>
       <span className="cfop-preload-cube"/>
      </div>
      <span>正在载入白色灵巧手与三维舞台…</span>
     </div>
    </div>
   )}
  </div>
 );
});
export default TeachingStage;
