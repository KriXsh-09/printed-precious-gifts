import {AmbientLight, BufferGeometry, CatmullRomCurve3, DirectionalLight, DoubleSide,
  Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, OrthographicCamera,
  Scene, TubeGeometry, Vector3, WebGLRenderer, MathUtils} from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const ease=MathUtils.smoothstep;
export function parcel(canvas:HTMLCanvasElement){
  const renderer=new WebGLRenderer({canvas,alpha:true,antialias:true});
  const scene=new Scene();
  const camera=new OrthographicCamera(-2,2,2,-2,.1,40);
  camera.position.z=10;
  const key=new DirectionalLight(0xfff1da,2.25);
  key.position.set(-4,6,4);
  const edge=new DirectionalLight(0xffd1b6,3);
  edge.position.set(2,4,-3);
  scene.add(key,edge,new AmbientLight(0xfff8f4,1.45));
  const gift=new Group(),base=new Group(),lid=new Group();
  gift.add(base,lid);
  scene.add(gift);
  const material=(color:number,roughness=.42)=>new MeshStandardMaterial({color,roughness,side:DoubleSide});
  const ivory=material(0xffe8be), ink=material(0x462322),gold=material(0xffbe02,.29);
  const berry=material(0xce3678,.27), rose=material(0xff88ac,.35);
  const box=(parent:Group,mat:MeshStandardMaterial,w:number,h:number,d:number,x:number,y:number,z:number,r=.055)=>{
    const mesh=new Mesh(new RoundedBoxGeometry(w,h,d,3,r),mat);
    mesh.position.set(x,y,z);
    parent.add(mesh);
    return mesh;
  };
  // Hollow walls and a recessed floor. The front trim follows the open G in the wordmark.
  for(const side of [-1,1]){
    box(base,ivory,2.22,1.54,.105,0,-.5,side*.9);
    box(base,ivory,.105,1.54,1.83,side*1.057,-.5,0);
  }
  box(base,material(0xa75636),2.1,.08,1.8,0,-1.22,0);
  box(base,ink,2.21,.066,1.89,0,-1.239,0);
  box(lid,ink,2.46,.55,2.12,0,0,0,.09);
  box(lid,gold,2.48,.45,2.14,0,.005,0,.075);
  box(lid,material(0xffdf65),2.39,.065,2.06,0,.257,0);
  box(lid,ivory,.3,.048,.018,.87,.02,1.07,.012);
  box(lid,ivory,.055,.048,.018,.62,.02,1.07,.012);
  const stroke=(points:number[][],radius:number,mat:MeshStandardMaterial)=>{
    const path=new CatmullRomCurve3(points.map(([x,y])=>new Vector3(x,y,.956)),false,'catmullrom',.25);
    base.add(new Mesh(new TubeGeometry(path,96,radius,10),mat));
  };
  stroke([[-1.043,.19],[-1.043,-1],[-1,-1.14],[-.85,-1.19],[.85,-1.19],[1,-1.14],[1.04,-1],[1.04,-.48],[.98,-.43],[-.39,-.43],[-.46,-.49],[-.46,-.67],[-.39,-.72],[1.04,-.72]],.048,ink);
  box(base,gold,1.4,.2,.038,.294,-.574,.961,.018);
  stroke([[-.83,-.52],[-.83,-.9],[-.75,-.98],[-.46,-.98]],.04,ink);
  box(base,ink,.09,.09,.08,-.31,-.98,.96);
  // Satin loops with a half twist at the knot and contrasting piped edges.
  for(const side of [-1,1]){
    const curve=new CatmullRomCurve3([[0,.36,.1],[.31,.82,.01],[.69,1.02,-.08],[.88,.84,-.03],[.83,.58,.1],[.48,.42,.18],[.05,.35,.19]].map(([x,y,z])=>new Vector3(side*x,y,z)));
    const vertices:number[]=[],indices:number[]=[];
    const seams:Vector3[][]=[[],[]];
    for(let i=0;i<=64;i++){
      const u=i/64,mid=curve.getPoint(u),axis=curve.getTangent(u);
      const across=new Vector3(0,0,1).applyAxisAngle(axis,side*(.4+u*1.9));
      for(let j=0;j<2;j++){
        const v=mid.clone().addScaledVector(across,(j-.5)*(.21+.18*Math.sin(u*Math.PI)));
        vertices.push(...v.toArray());
        seams[j].push(v);
      }
      const k=i*2;
      if(i)indices.push(k-2,k-1,k,k,k-1,k+1);
    }
    const geo=new BufferGeometry();
    geo.setAttribute('position',new Float32BufferAttribute(vertices,3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    lid.add(new Mesh(geo,berry));
    seams.forEach((line,i)=>lid.add(new Mesh(new TubeGeometry(new CatmullRomCurve3(line),64,.015,8),i?rose:ink)));
  }
  box(lid,berry,.42,.34,.53,0,.445,.13,.15);
  box(lid,berry,.32,.048,2.04,0,.308,0);
  const width=()=>canvas.clientWidth;
  const resize=()=>{
    const size=Math.min(1100,Math.round(width()*Math.min(devicePixelRatio,2)));
    renderer.setSize(size,size,false);
  };
  resize();
  return {resize,draw(p:number,x:number){
    const lift=ease(p,.06,.55),fly=ease(p,.24,.7),sink=ease(p,.46,.93);
    gift.rotation.set(.21-.11*sink,-.31+.32*ease(p,0,.7)+x*.1,0);
    gift.position.y=-.13-.11*ease(p,0,.1);
    base.position.y=-2.72*sink;
    lid.position.set(2.1*fly,.32+1.36*lift+2*fly,0);
    lid.rotation.set(-.34*lift,.36*fly,-.32*lift-.31*fly);
    renderer.render(scene,camera);
  },dispose(){
    scene.traverse(obj=>{if(obj instanceof Mesh){obj.geometry.dispose();obj.material.dispose()}});
    renderer.dispose();
  }};
}
