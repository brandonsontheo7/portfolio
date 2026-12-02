"use client";

import { Component, type ReactNode } from "react";

/**
 * Menangkap error saat Scene dirender: WebGL gagal dibuat, chunk Three.js
 * gagal diunduh, dan sebagainya. Hasilnya: fallback (poster) menggantikan
 * objek 3D, halaman tidak rusak.
 */
export default class SceneBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    if (process.env.NODE_ENV !== "production") {
      console.warn("[SceneBoundary] Scene gagal dirender, memakai poster.", error);
    }
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
