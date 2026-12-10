import { AmbientLight, ACESFilmicToneMapping, BufferGeometry, CircleGeometry, Color, ConeGeometry, CylinderGeometry, DirectionalLight, DoubleSide, EdgesGeometry, GridHelper, Group, HemisphereLight, LineBasicMaterial, LineSegments, Material, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PerspectiveCamera, PlaneGeometry, Quaternion, RingGeometry, Scene, Vector3, WebGLRenderer } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CubeModel, type CubeFocusMode } from '../scene/cube-model';
import { MechanicalArm } from '../scene/arm';
import { DEFAULT_PALETTE, NORMALS, moveAngle, type Move, type Palette } from '../core/cube';
import { CENTER, type HandPose, type MotionFrame, type Side } from '../scene/motion';
import { contactTarget } from '../scene/finger-contact';
import metadata from '../scene/finger-rig.json';
import { fingerJoints } from '../scene/finger-rig';

const HANDS_MODEL_URL = '/models/wuji-teaching/wuji-teaching-hands.glb';
let sharedHandsPromise: Promise<Group> | null = null;

export function preloadWujiHandsModel(): Promise<Group> {
  if (!sharedHandsPromise) {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    sharedHandsPromise = loader
      .loadAsync(HANDS_MODEL_URL)
      .then((gltf) => gltf.scene)
      .catch((err) => {
        sharedHandsPromise = null;
        throw err;
      });
  }
  return sharedHandsPromise;
}

if (typeof window !== 'undefined' && typeof window.location?.origin === 'string' && /^https?:/.test(window.location.protocol)) {
  void preloadWujiHandsModel().catch(() => {});
}

export class WujiSampleView {
  readonly scene=new Scene();
  readonly camera=new PerspectiveCamera(36,1,.01,24);
  readonly renderer=new WebGLRenderer({antialias:true,alpha:true});
  readonly cube=new CubeModel();
  palette:Palette=DEFAULT_PALETTE;
  focusMode:CubeFocusMode='off';
  readonly controls:OrbitControls;
  private observer:ResizeObserver;
  private model?:Group;
  private roots={} as Record<Side,Object3D>;
  private joints=new Map<string,{node:Object3D;base:Quaternion;axis:Vector3;lower:number;upper:number}>();
  private arms={left:new MechanicalArm('left'),right:new MechanicalArm('right')};
  private materials:MeshStandardMaterial[]=[];
  private highlight=new Map<Side,Map<number,MeshStandardMaterial[]>>();
  private ghostEnabled=false;
  private xrayEnabled=false;
  private xrayLines:LineSegments[]=[];
  private xrayEdgeCache=new WeakMap<BufferGeometry,EdgesGeometry>();
  private xrayPrimaryLineMat=new LineBasicMaterial({color:'#f2f7ff',transparent:true,opacity:.86,depthTest:true,depthWrite:false});
  private xrayFringeLineMat=new LineBasicMaterial({color:'#38e8ff',transparent:true,opacity:.28,depthTest:true,depthWrite:false});
  private xrayShellMat=new MeshBasicMaterial({color:'#05080d',transparent:true,opacity:.14,depthTest:true,depthWrite:false});
  private contactGroup=new Group();
  private supportBadges:Group[]=[];
  private supportMat?:MeshBasicMaterial;
  private driveBadge=new Group();
  private driveMat?:MeshBasicMaterial;
  private driveArrow=new Group();
  private arrowMat?:MeshBasicMaterial;
  private contactMeshes:Mesh[]=[];
  private floorMesh:Mesh;
  private gridHelper:GridHelper;
  private keyLight?:DirectionalLight;
  private rimLight?:DirectionalLight;
  constructor(readonly host:HTMLElement) {
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
    this.renderer.toneMapping=ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.25;
    this.renderer.domElement.setAttribute('role','img');this.renderer.domElement.setAttribute('aria-label','真实早期白色机械手三维样片，可拖动查看');
    host.append(this.renderer.domElement);
    this.controls=new OrbitControls(this.camera,this.renderer.domElement);this.controls.target.copy(CENTER);this.controls.enablePan=false;this.controls.enableDamping=false;this.controls.minDistance=.25;this.controls.maxDistance=12;this.controls.maxPolarAngle=Math.PI*.9;
    this.scene.add(new AmbientLight('#e2ebec',.6),new HemisphereLight('#dfeeff','#1b201e',2));
    for(const [idx,[color,intensity,position]] of ([['#fff3df',3,[.6,1,.7]],['#9dcde8',2,[-.6,.8,-.4]],['#ffffff',1,[0,.2,-.6]]] as const).entries()){const l=new DirectionalLight(color,intensity);l.position.set(position[0],position[1],position[2]);if(idx===0)this.keyLight=l;if(idx===1)this.rimLight=l;this.scene.add(l);}
    this.initContactIndicators();
    this.scene.add(this.cube.root,this.arms.left.root,this.arms.right.root,this.contactGroup);
    this.floorMesh=new Mesh(new PlaneGeometry(4,4),new MeshStandardMaterial({color:'#020203',metalness:.15,roughness:.85}));this.floorMesh.rotation.x=-Math.PI/2;this.floorMesh.position.y=.005;this.scene.add(this.floorMesh);
    this.gridHelper=new GridHelper(2,30,'#1f1f24','#0f0f13');this.gridHelper.position.y=.006;this.scene.add(this.gridHelper);
    this.observer=new ResizeObserver(()=>this.resize());this.observer.observe(host);this.resize();this.reset('front');
  }
  private initContactIndicators() {
    const ringGeo=new RingGeometry(.0024,.0042,24);
    const dotGeo=new CircleGeometry(.0013,16);
    const supportMat=new MeshBasicMaterial({color:'#4dc9b0',transparent:true,opacity:.78,side:DoubleSide,depthTest:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
    this.supportMat=supportMat;
    for(let i=0;i<8;i++){
      const g=new Group();
      const ring=new Mesh(ringGeo,supportMat);
      const dot=new Mesh(dotGeo,supportMat);
      this.contactMeshes.push(ring,dot);
      g.add(ring,dot);
      g.visible=false;
      this.supportBadges.push(g);
      this.contactGroup.add(g);
    }
    const driveRingGeo=new RingGeometry(.0032,.0056,28);
    const driveDotGeo=new CircleGeometry(.0018,18);
    const driveMat=new MeshBasicMaterial({color:'#6de9ff',transparent:true,opacity:.92,side:DoubleSide,depthTest:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
    this.driveMat=driveMat;
    const dRing=new Mesh(driveRingGeo,driveMat);
    const dDot=new Mesh(driveDotGeo,driveMat);
    this.contactMeshes.push(dRing,dDot);
    this.driveBadge.add(dRing,dDot);
    const shaftGeo=new CylinderGeometry(.0007,.0007,.011,12);
    shaftGeo.translate(0,.0055,0);
    const headGeo=new ConeGeometry(.0021,.0048,14);
    headGeo.translate(0,.0132,0);
    const arrowMat=new MeshBasicMaterial({color:'#8df0ff',transparent:true,opacity:.94,depthTest:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
    this.arrowMat=arrowMat;
    const shaft=new Mesh(shaftGeo,arrowMat);
    const head=new Mesh(headGeo,arrowMat);
    this.contactMeshes.push(shaft,head);
    this.driveArrow.add(shaft,head);
    this.driveBadge.add(this.driveArrow);
    this.driveBadge.visible=false;
    this.contactGroup.add(this.driveBadge);
  }
  async load() {
    const baseScene=await preloadWujiHandsModel();
    this.model=baseScene.clone(true);this.scene.add(this.model);
    for(const side of ['left','right'] as const){
      const root=this.model.getObjectByName(`${side}_wuji`);if(!root)throw new Error('早期机械手资源不完整');this.roots[side]=root;
      for(const definition of metadata.sides[side].joints){if(definition.type==='fixed')continue;const node=this.model.getObjectByName(definition.name);if(!node)throw new Error(`缺少原关节 ${definition.name}`);
        this.joints.set(definition.name,{node,base:node.quaternion.clone(),axis:new Vector3().fromArray(definition.axis).normalize(),lower:definition.lower,upper:definition.upper});}
      const perFinger=new Map<number,MeshStandardMaterial[]>();this.highlight.set(side,perFinger);
      root.traverse(node=>{if(!(node instanceof Mesh))return;const materials=(Array.isArray(node.material)?node.material:[node.material]).map(m=>m.clone());node.material=Array.isArray(node.material)?materials:materials[0];
        let p:Object3D|null=node;let digit=0;while(p){const m=p.name.match(/finger(\d)/);if(m){digit=+m[1];break;}p=p.parent;}
        for(const m of materials)if(m instanceof MeshStandardMaterial){this.materials.push(m);if(!perFinger.has(digit))perFinger.set(digit,[]);perFinger.get(digit)!.push(m);}});
    }
    if(this.xrayEnabled)this.setXrayMode(true);
  }
  private ensureXrayEdges() {
    const roots:Object3D[]=[this.arms.left.root,this.arms.right.root];
    if(this.model)roots.push(this.model);
    for(const root of roots){
      root.traverse(node=>{
        if(!(node instanceof Mesh)||node.userData.__xrayBuilt)return;
        node.userData.__xrayBuilt=true;
        let edgesGeo=this.xrayEdgeCache.get(node.geometry);
        if(!edgesGeo){
          edgesGeo=new EdgesGeometry(node.geometry,24);
          this.xrayEdgeCache.set(node.geometry,edgesGeo);
        }
        const primary=new LineSegments(edgesGeo,this.xrayPrimaryLineMat);
        primary.name='__xray_edges__';
        primary.renderOrder=3;
        primary.visible=this.xrayEnabled;
        const fringe=new LineSegments(edgesGeo,this.xrayFringeLineMat);
        fringe.name='__xray_fringe__';
        fringe.renderOrder=3;
        fringe.scale.set(1.006,1.006,1.006);
        fringe.visible=this.xrayEnabled;
        node.add(primary,fringe);
        this.xrayLines.push(primary,fringe);
      });
    }
  }
  setXrayMode(enabled:boolean) {
    this.xrayEnabled=enabled;
    this.cube.setXrayMode(enabled);
    if(enabled)this.ensureXrayEdges();
    for(const line of this.xrayLines)line.visible=enabled;
    for(const armSide of ['left','right'] as const){
      this.arms[armSide].root.traverse(node=>{
        if(!(node instanceof Mesh))return;
        if(!node.userData.__origMat)node.userData.__origMat=node.material;
        node.material=enabled?this.xrayShellMat:(node.userData.__origMat as Material);
        node.renderOrder=enabled?2:0;
      });
    }
    if(this.model){
      this.model.traverse(node=>{
        if(!(node instanceof Mesh))return;
        node.renderOrder=enabled?2:0;
      });
    }
    for(const m of this.contactMeshes)m.renderOrder=enabled?5:0;
    if(this.supportMat){this.supportMat.opacity=enabled?.95:.78;this.supportMat.needsUpdate=true;}
    if(this.driveMat){this.driveMat.opacity=enabled?.98:.92;this.driveMat.needsUpdate=true;}
    if(this.arrowMat){this.arrowMat.opacity=enabled?.98:.94;this.arrowMat.needsUpdate=true;}
    for(const m of this.materials){
      if(enabled){
        m.transparent=true;
        m.opacity=.08;
        m.depthWrite=false;
        m.emissive.set('#8ed8ff');
        m.emissiveIntensity=.16;
      }else{
        m.transparent=this.ghostEnabled;
        m.opacity=this.ghostEnabled?.25:1;
        m.depthWrite=!this.ghostEnabled;
        m.emissive.set('#000000');
        m.emissiveIntensity=0;
      }
      m.needsUpdate=true;
    }
  }
  setExploded(amount:number) {
    this.cube.exploded=Math.max(0,Math.min(1.5,amount));
  }
  setOrthoCut(cut:'off'|'front'|'top'|'side') {
    if(cut==='off')return;
    const rect=this.host.getBoundingClientRect();
    if(rect.width>0&&rect.height>0){
      const hostAspect=rect.width/rect.height;
      if(Math.abs(this.camera.aspect-hostAspect)>1e-4){
        this.camera.aspect=hostAspect;
      }
    }
    const aspect=Math.max(.36,this.camera.aspect||1);
    const wideScale=aspect<1?Math.min(5.2,1.95/aspect):1;
    // Portrait ortho cuts used to retreat until the full arm span fit, which
    // left the hands as a thin band. Front and top are wide, flat shots, so
    // they come in further. The side profile is already tall, so it only
    // comes in halfway. Never closer than the landscape cut (scale 1).
    const portraitFactor=cut==='side'?.5:.26;
    const aspectScale=aspect<1?Math.max(1,wideScale*portraitFactor):1;
    this.camera.fov=15;
    if(cut==='front'){
      this.camera.position.set(0,.355,1.56*aspectScale);
      this.controls.target.set(0,.355,0);
    }else if(cut==='top'){
      const topDist=aspect<1?1.52*aspectScale:1.38;
      this.camera.position.set(0,.34+topDist,.04*aspectScale);
      this.controls.target.set(0,.34,0);
    }else if(cut==='side'){
      this.camera.position.set(1.56*aspectScale,.35+.01*aspectScale,.02*aspectScale);
      this.controls.target.set(0,.35,0);
    }
    this.camera.updateProjectionMatrix();
    this.controls.update();
  }
  private apply(side:Side,pose:HandPose) {
    this.roots[side].position.copy(pose.position);this.roots[side].quaternion.copy(pose.quaternion);
    for(const [name,value] of Object.entries(pose.joints??{})){const j=this.joints.get(name);if(!j)throw new Error(`未知关节 ${name}`);
      if(!Number.isFinite(value)||value<j.lower-1e-6||value>j.upper+1e-6)throw new Error(`样片关节超出允许范围 ${name}`);
      j.node.quaternion.copy(j.base).multiply(new Quaternion().setFromAxisAngle(j.axis,value));}
    this.arms[side].update(pose.position,pose.quaternion);
  }
  private updateContacts(frame:MotionFrame,move?:Move,shape=false) {
    for(const badge of this.supportBadges)badge.visible=false;
    this.driveBadge.visible=false;
    if(shape||!frame.contacts?.length||this.cube.exploded>.05)return;
    const zAxis=new Vector3(0,0,1),yAxis=new Vector3(0,1,0);
    const supportLift=this.xrayEnabled?.0014:.0008;
    const driveLift=this.xrayEnabled?.0016:.001;
    let supportIdx=0;
    for(const c of frame.contacts){
      const target=contactTarget(c,move,frame.angle,frame.orientation);
      const normal=target.normal.clone().normalize();
      if(c.role==='support'){
        if(supportIdx>=this.supportBadges.length)continue;
        const badge=this.supportBadges[supportIdx++];
        badge.position.copy(target.point).addScaledVector(normal,supportLift);
        badge.quaternion.setFromUnitVectors(zAxis,normal);
        badge.visible=true;
      }else if(c.role==='drive'&&(frame.stage==='CONTACT'||frame.stage==='TURN'||frame.stage==='PREPARE')){
        this.driveBadge.position.copy(target.point).addScaledVector(normal,driveLift);
        this.driveBadge.quaternion.setFromUnitVectors(zAxis,normal);
        this.driveBadge.visible=true;
        if(move&&(frame.stage==='CONTACT'||frame.stage==='TURN')){
          const axis=new Vector3(...NORMALS[move.face]).applyQuaternion(frame.orientation).normalize();
          const r=target.point.clone().sub(CENTER);
          const sign=Math.sign(moveAngle(move))||1;
          const worldTangent=axis.multiplyScalar(sign).cross(r);
          worldTangent.addScaledVector(normal,-worldTangent.dot(normal));
          if(worldTangent.lengthSq()>1e-8){
            worldTangent.normalize();
            const localDir=worldTangent.applyQuaternion(this.driveBadge.quaternion.clone().invert()).normalize();
            this.driveArrow.quaternion.setFromUnitVectors(yAxis,localDir);
            this.driveArrow.visible=true;
          }else this.driveArrow.visible=false;
        }else this.driveArrow.visible=false;
      }
    }
  }
  update(frame:MotionFrame,state:string,move?:Move,shape=false,open=false) {
    if(!this.model)return;
    for(const side of ['left','right'] as const){let pose=frame[side];
      if(shape&&open){pose={...pose,position:pose.position.clone(),quaternion:pose.quaternion.clone(),joints:{...pose.joints}};
        for(let digit=1;digit<=5;digit++){const js=fingerJoints(side,digit as 1|2|3|4|5);js.forEach((j,i)=>pose.joints![j.name]=Math.max(j.lower,Math.min(j.upper,digit===1?[.35,.15,.15,.15][i]:[.06,0,.12,.15][i])));}}
      this.apply(side,pose);
      for(const [digit,materials] of this.highlight.get(side)!){
        const isDrive=!shape&&digit>0&&side===frame.active&&digit===frame.activeFinger;
        const isSupport=!shape&&digit>0&&!isDrive&&!!frame.contacts?.some(c=>c.side===side&&c.finger===digit&&c.role==='support');
        const isRelease=isDrive&&frame.stage==='RELEASE';
        const emissive=this.xrayEnabled?(isDrive?'#ff3b30':isSupport?'#4dc9b0':'#8ed8ff'):isRelease?'#3e6372':isDrive?(frame.stage==='TURN'||frame.stage==='CONTACT'?'#388c9e':'#2d6878'):isSupport?'#1f5c50':'#000000';
        const intensity=this.xrayEnabled?(isDrive?.48:isSupport?.28:.14):isDrive?(frame.stage==='TURN'||frame.stage==='CONTACT'?.32:.24):isSupport?.16:0;
        const opacity=this.xrayEnabled?(isDrive?.2:isSupport?.14:.07):!this.ghostEnabled?1:isDrive?.82:isSupport?.45:.22;
        const depthWrite=this.xrayEnabled?false:!this.ghostEnabled||isDrive;
        for(const m of materials){
          m.emissive.set(emissive);
          m.emissiveIntensity=intensity;
          if(this.ghostEnabled||this.xrayEnabled){m.transparent=true;m.opacity=opacity;m.depthWrite=depthWrite;}
        }
      }
    }
    this.updateContacts(frame,move,shape);
    this.cube.root.visible=!shape;
    this.cube.update(state,this.palette,frame.orientation,move,frame.angle,this.focusMode);
    this.model.updateMatrixWorld(true);
  }
  ghost(enabled:boolean){this.ghostEnabled=enabled;if(this.xrayEnabled)return;for(const m of this.materials){m.transparent=enabled;m.opacity=enabled?.25:1;m.depthWrite=!enabled;m.needsUpdate=true;}}
  setHeroStage(enabled:boolean){
    this.renderer.toneMappingExposure=enabled?1.38:1.25;
    this.gridHelper.visible=!enabled;
    this.floorMesh.visible=!enabled;
    this.scene.background=enabled?new Color('#000000'):null;
    const floorMat=this.floorMesh.material as MeshStandardMaterial;
    floorMat.color.set('#000000');
    floorMat.roughness=enabled?.48:.85;
    if(this.keyLight)this.keyLight.intensity=enabled?3.6:3;
    if(this.rimLight){this.rimLight.intensity=enabled?2.8:2;this.rimLight.color.set(enabled?'#74d8ff':'#9dcde8');}
  }
  reset(view:'front'|'side'|'rear'|'wide'='front') {this.camera.position.set(...(view==='front'?[.08,.52,.45]:view==='side'?[-.42,.66,.12]:view==='rear'?[.04,.55,-.42]:[.9,.82,1.05]) as [number,number,number]);this.controls.target.copy(view==='wide'?new Vector3(0,.3,0):CENTER);this.controls.update();}
  private resize(){const {width,height}=this.host.getBoundingClientRect();if(!width||!height)return;this.camera.aspect=width/height;this.camera.updateProjectionMatrix();this.renderer.setSize(width,height,false);}
  render(){this.renderer.render(this.scene,this.camera);}
  dispose(){this.observer.disconnect();this.controls.dispose();this.cube.dispose();this.scene.traverse(n=>{if(n instanceof Mesh||n instanceof LineSegments)n.geometry.dispose();});this.xrayPrimaryLineMat.dispose();this.xrayFringeLineMat.dispose();this.xrayShellMat.dispose();this.supportMat?.dispose();this.driveMat?.dispose();this.arrowMat?.dispose();this.materials.forEach(m=>m.dispose());this.renderer.dispose();}
}
