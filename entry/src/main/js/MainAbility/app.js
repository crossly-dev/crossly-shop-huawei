// Application lifecycle. Nothing to set up: every page loads what it needs.
export default {
  onCreate() {
    console.info('Crossly Shop started');
  },
  onDestroy() {
    console.info('Crossly Shop stopped');
  },
};
