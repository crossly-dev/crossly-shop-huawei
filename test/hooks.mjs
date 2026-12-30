export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith('@system.')) {
    return {
      url: new URL('./stubs/' + specifier.slice(1) + '.mjs', import.meta.url).href,
      shortCircuit: true,
    };
  }
  return nextResolve(specifier, context);
}
