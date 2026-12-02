// A broker that never answers, so the host's relay stays idle and tests stay offline.
const client = () => ({ connected: false, on() {}, subscribe() {}, publish() {}, end() {} });
export default { connect: client };
