import {trackBottom,visibleLowerPose} from './bottomFit.js';
import {liveFit} from './liveFit.js';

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
