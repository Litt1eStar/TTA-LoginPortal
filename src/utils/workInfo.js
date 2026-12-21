// Work info = project name, summary, links and video (tracks with needsWorkInfo).
// Registration and work submission happen at different times, so an admin switches it on and off.
// workInfo: { open: boolean, deadline: ISO string }, sent by the server.

export const showsWorkInfo = (track, workInfo) => !!track?.needsWorkInfo && !!workInfo?.open;

// A registered (locked) team can still fill in its work info while it is open.
// The member list stays locked.
export const canEditWorkAfterSubmit = (track, status, workInfo, now = Date.now()) =>
  showsWorkInfo(track, workInfo) && status === 'submitted' && now <= Date.parse(workInfo.deadline);
