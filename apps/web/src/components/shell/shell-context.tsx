'use client';

import { createContext, useContext } from 'react';

/**
 * prototype: wireframes under /dev (mock search, notifications, every nav item).
 * app: the real product — only routes that exist, no mock data, plus sign-out.
 */
export interface ShellMode { mode: 'prototype' | 'app'; onSignOut?: () => void }

export const ShellContext = createContext<ShellMode>({ mode: 'prototype' });
export const useShell = () => useContext(ShellContext);
