"use client";

/* eslint-disable @next/next/no-img-element -- media assets may be served from configured media origins. */

import React, { useState } from "react";
import { createUsePuck } from "@puckeditor/core";
import { isSafeMediaUrl } from "../types/style-tokens";
import { PuckMediaPickerModal, type SelectedMediaPayload } from "./puck-media-picker-modal";

export type SiblingSyncOptions = {
  assetIdKey?: string;
  altKey?: string;
  captionKey?: string;
  kind?: "cms-media" | "branding" | "homepage";
};

const usePagePuck = createUsePuck();

function setNestedProp(root: Record<string, unknown>, path: string, value: unknown): Record<string, unknown> {
  const clone = structuredClone(root);
  const parts = path.replace(/\[(\d+)\]/g, ".$1").split(".").filter(Boolean);
  if (parts.length === 0) return clone;
  let cursor: Record<string, unknown> | unknown[] = clone;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const key = parts[i];
    const next = Array.isArray(cursor) ? cursor[Number(key)] : cursor[key];
    if (!next || typeof next !== "object") return clone;
    cursor = next as Record<string, unknown> | unknown[];
  }
  const leaf = parts[parts.length - 1];
  if (Array.isArray(cursor)) {
    cursor[Number(leaf)] = value;
  } else {
    cursor[leaf] = value;
  }
  return clone;
}

function getNestedProp(root: Record<string, unknown>, path: string): unknown {
  const parts = path.replace(/\[(\d+)\]/g, ".$1").split(".").filter(Boolean);
  let cursor: unknown = root;
  for (const key of parts) {
    if (!cursor || typeof cursor !== "object") return undefined;
    cursor = Array.isArray(cursor) ? cursor[Number(key)] : (cursor as Record<string, unknown>)[key];
  }
  return cursor;
}

function siblingPath(fieldName: string, siblingKey: string): string {
  const dot = fieldName.lastIndexOf(".");
  if (dot === -1) return siblingKey;
  return `${fieldName.slice(0, dot + 1)}${siblingKey}`;
}

export function MediaUrlFieldControl({
  label,
  value,
  fieldName,
  onChange,
  options,
}: {
  label: string;
  value: string;
  fieldName: string;
  onChange: (next: string) => void;
  options: SiblingSyncOptions;
}) {
  const [open, setOpen] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [broken, setBroken] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);
  const appState = usePagePuck((state) => state.appState);
  const dispatch = usePagePuck((state) => state.dispatch);
  const selectedItem = usePagePuck((state) => state.selectedItem);

  const isRoot = !selectedItem;
  const propsObj = (isRoot
    ? appState.data.root.props
    : selectedItem?.props) as Record<string, unknown> | undefined;

  const assetIdPath = options.assetIdKey ? siblingPath(fieldName, options.assetIdKey) : null;
  const currentAssetId =
    assetIdPath && propsObj ? (getNestedProp(propsObj, assetIdPath) as string | undefined) : undefined;

  const applySiblingUpdates = (patch: Array<{ path: string; value: unknown }>) => {
    if (patch.length === 0) return;
    if (isRoot) {
      let nextRootProps = { ...(appState.data.root.props as Record<string, unknown>) };
      for (const entry of patch) {
        nextRootProps = setNestedProp(nextRootProps, entry.path, entry.value);
      }
      dispatch({
        type: "setData",
        data: (prev) => ({
          ...prev,
          root: { ...prev.root, props: nextRootProps as typeof prev.root.props },
        }),
      });
      return;
    }
    if (!appState.ui.itemSelector || !selectedItem) return;
    let nextProps = { ...(selectedItem.props as Record<string, unknown>) };
    for (const entry of patch) {
      nextProps = setNestedProp(nextProps, entry.path, entry.value);
    }
    dispatch({
      type: "replace",
      destinationIndex: appState.ui.itemSelector.index,
      destinationZone: appState.ui.itemSelector.zone || "root:default-zone",
      data: { ...selectedItem, props: nextProps as typeof selectedItem.props },
    });
  };

  const handleSelect = (assets: SelectedMediaPayload[]) => {
    const asset = assets[0];
    if (!asset) return;
    setBroken(false);
    setUrlError(null);
    const updates: Array<{ path: string; value: unknown }> = [{ path: fieldName, value: asset.url }];
    if (options.assetIdKey) {
      updates.push({ path: siblingPath(fieldName, options.assetIdKey), value: asset.assetId });
    }
    if (options.altKey && asset.altText) {
      updates.push({ path: siblingPath(fieldName, options.altKey), value: asset.altText });
    }
    if (options.captionKey && asset.caption) {
      updates.push({ path: siblingPath(fieldName, options.captionKey), value: asset.caption });
    }
    if (updates.length > 1) {
      applySiblingUpdates(updates);
    } else {
      onChange(asset.url);
    }
  };

  const handleRemove = () => {
    setBroken(false);
    setUrlError(null);
    if (options.assetIdKey) {
      applySiblingUpdates([
        { path: fieldName, value: "" },
        { path: siblingPath(fieldName, options.assetIdKey), value: "" },
      ]);
    } else {
      onChange("");
    }
  };

  const handleManualUrlChange = (nextUrl: string) => {
    if (/^data:/i.test(nextUrl.trim())) {
      setUrlError("Inline base64 images are blocked. Upload to the Media Library instead.");
      return;
    }
    if (nextUrl.trim() && !isSafeMediaUrl(nextUrl)) {
      setUrlError("Enter a valid relative path (/images/...) or HTTP(S) URL.");
      return;
    }
    setUrlError(null);
    setBroken(false);
    if (options.assetIdKey && currentAssetId) {
      applySiblingUpdates([
        { path: fieldName, value: nextUrl },
        { path: siblingPath(fieldName, options.assetIdKey), value: "" },
      ]);
    } else {
      onChange(nextUrl);
    }
  };

  return (
    <div className="hpb-media-field">
      <div className={`hpb-media-field__preview${/\.svg(\?|$)/i.test(value) ? " is-contain" : ""}`}>
        {value && !broken ? (
          <img src={value} alt={label} onError={() => setBroken(true)} />
        ) : (
          <span className="hpb-media-field__empty">
            {value && broken ? "Missing / unavailable" : "No image selected"}
          </span>
        )}
      </div>

      <div className="hpb-media-field__meta">
        {currentAssetId ? (
          <span className="hpb-media-field__badge is-linked">Library asset</span>
        ) : value ? (
          <span className="hpb-media-field__badge">Legacy / URL</span>
        ) : null}
        {value ? (
          <span className="hpb-media-field__url" title={value}>
            {value}
          </span>
        ) : null}
      </div>

      <div className="hpb-media-field__actions">
        <button type="button" className="hpb-media-field__btn is-primary" onClick={() => setOpen(true)}>
          {value ? "Replace" : "Choose image"}
        </button>
        {value ? (
          <button type="button" className="hpb-media-field__btn" onClick={handleRemove}>
            Remove
          </button>
        ) : null}
        <button
          type="button"
          className="hpb-media-field__link"
          onClick={() => setShowManual((prev) => !prev)}
        >
          {showManual ? "Hide URL" : "URL"}
        </button>
      </div>

      {showManual && (
        <div className="hpb-media-field__manual">
          <input
            type="text"
            value={value}
            onChange={(event) => handleManualUrlChange(event.target.value)}
            placeholder="/images/... or https://..."
            aria-label={`${label} URL`}
          />
          {urlError && <p className="hpb-media-field__error">{urlError}</p>}
        </div>
      )}

      <PuckMediaPickerModal
        isOpen={open}
        onClose={() => setOpen(false)}
        onSelect={handleSelect}
        currentUrl={value}
        currentAssetId={currentAssetId}
        title={`Select ${label}`}
        kind={options.kind}
      />
    </div>
  );
}

export function MultiGalleryButtonControl() {
  const [open, setOpen] = useState(false);
  const appState = usePagePuck((state) => state.appState);
  const dispatch = usePagePuck((state) => state.dispatch);
  const selectedItem = usePagePuck((state) => state.selectedItem);

  const handleMultiSelect = (assets: SelectedMediaPayload[]) => {
    if (!assets.length || !selectedItem || !appState.ui.itemSelector) return;
    const currentImages = Array.isArray((selectedItem.props as { images?: unknown }).images)
      ? ([...(selectedItem.props as { images: Array<Record<string, unknown>> }).images])
      : [];
    const appended = assets.map((asset) => ({
      src: asset.url,
      assetId: asset.assetId,
      alt: asset.altText || asset.title || "",
      caption: asset.caption || "",
    }));
    dispatch({
      type: "replace",
      destinationIndex: appState.ui.itemSelector.index,
      destinationZone: appState.ui.itemSelector.zone || "root:default-zone",
      data: {
        ...selectedItem,
        props: {
          ...selectedItem.props,
          images: [...currentImages, ...appended],
        },
      },
    });
  };

  return (
    <div className="hpb-media-multi">
      <button type="button" className="hpb-media-field__btn is-primary" onClick={() => setOpen(true)}>
        + Add multiple from Media Library
      </button>
      <PuckMediaPickerModal
        isOpen={open}
        onClose={() => setOpen(false)}
        onSelect={handleMultiSelect}
        multiple
        title="Add gallery images"
      />
    </div>
  );
}
