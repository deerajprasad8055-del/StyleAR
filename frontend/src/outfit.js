import {trackBottom,visibleLowerPose} from './bottomFit.js';
import {liveFit} from './liveFit.js';

// A paired outfit needs room for the legs, so the close-up shirt framing
// threshold cannot be used to unlock capture.
export function outfitAlignment(points){
  const a=points?.[11], b=points?.[12];
  const visible=Boolean(a?.visibility>.35 && b?.visibility>.35 && visibleLowerPose(points));
  const level=visible && Math.abs(a.y-b.y)<.07 && Math.abs(points[23].y-points[24].y)<.08;
  const centered=visible && Math.abs((a.x+b.x)/2-.5)<.10;
  const hipsTracked=visible && Math.min(a.y,b.y)>.12 && Math.max(points[23].y,points[24].y)<.75;
  const tip=!visible || !hipsTracked ? 'Show shoulders, hips and both knees' :
    !centered ? 'Move to the center of the frame' : !level ? 'Level your shoulders and hips' : '';
  return {checks:{visible,level,centered,hipsTracked},tip,ready:!tip};
}

// Use the same frame as the shirt, but keep hip and shoulder scale histories separate.
export function fitOutfitBottom(points,width,height,item,size,history,frame){
  if(!visibleLowerPose(points)){
    history.lower=null;
    history.span=null;
    history.pantWidths=null;
    return null;
  }
  history.coverage=frame.coverage;
  history.segmented=frame.segmented;
  return liveFit(trackBottom(points,history),width,height,item,size,history);
}
