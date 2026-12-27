import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default [
  { ignores: ['node_modules/', 'apps/story/.next/', 'apps/story/out/', 'apps/story/next-env.d.ts'] },
  js.configs.recommended,
  {
    languageOptions: { ecmaVersion: 2023, sourceType: 'module', globals: { ...globals.browser, ...globals.node } },
    rules: { 'no-unused-vars': ['error', { argsIgnorePattern: '^_' }] },
  },
  // The story app is TypeScript and React.
  ...tseslint.configs.recommended.map((c) => ({ ...c, files: ['apps/story/**/*.{ts,tsx}'] })),
  {
    files: ['apps/story/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: { ...reactHooks.configs.recommended.rules, 'no-unused-vars': 'off', '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }] },
  },
  // The canvas is imperative by design: React Three Fiber hands the camera, the scene and the
  // materials to a frame callback to mutate every frame. The immutability rule is written for render
  // purity and cannot tell that apart, so it is off for the stage files only.
  {
    files: ['apps/story/components/Stage.tsx', 'apps/story/components/stage/**/*.{ts,tsx}'],
    rules: { 'react-hooks/immutability': 'off' },
  },
];
