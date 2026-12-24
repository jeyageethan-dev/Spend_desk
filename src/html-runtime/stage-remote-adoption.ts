/** A verified cloud update may replace a clean view, never an unsaved edit. */
export function mayAdoptRemote(state:{hasDraft:boolean;conflict:boolean;writing:boolean;online:boolean;editing:boolean}):boolean{
 return state.online&&!state.hasDraft&&!state.conflict&&!state.writing&&!state.editing;
}
