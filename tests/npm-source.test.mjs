import assert from 'node:assert/strict'
import { test } from 'node:test'
import { join } from 'node:path'
import { parse } from '@babel/parser'
import { frameworkFiles, packagedSource } from '../tools/npm/stage-framework.mjs'
import { root, text } from './support.mjs'

test('npm staging preserves module tokens and line positions for every live source file', () => {
  function tokens(code) {
    return parse(code, {sourceType:'module', tokens:true}).tokens
      .filter(t => t.type !== 'CommentLine')
      .map(t => [t.type.label,code.slice(t.start,t.end), t.loc.start.line,t.loc.start.column])
  }
  assert.equal(new Set(frameworkFiles).size,frameworkFiles.length)
  for (const file of frameworkFiles) {
    if (!file.endsWith('.mjs')) continue
    const source = text(join(root,'packages/blessjs/src',file))
    const compact = packagedSource(source)
    assert.deepEqual(tokens(compact),tokens(source),file)
    assert.equal(packagedSource(compact),compact)
  }
})

test('npm staging retains license headers, tool annotations and embedded source', () => {
  const program = [
    '  // Internal explanation',
    'export const value = `',
    '// This line is part of a template',
    '` // Keep this trailing comment',
    '//# sourceURL=hello',
    '// @ts-ignore',
    '/* @__PURE__ */ example()'
  ].join('\r\n')
  assert.equal(packagedSource(program),program.slice(program.indexOf('\r')))
  for (const label of ['// Copyright 2025','/* SPDX-License-Identifier: MIT */','//! important','// @preserve']) {
    const source = label + '\n' + program
    assert.equal(packagedSource(source),source)
  }
})
