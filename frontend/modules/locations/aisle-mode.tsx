"use client";

// One aisle (Stories 10.2–10.6, 12.2; FR-42, FR-51): the open aisle's wall with its selection,
// `?loc=` pin, recommendations, Manual move… and moves drawer, and the drag on the wall (Story
// 12.2): the wall is wrapped in the drag slice's provider and only this mode passes `grid.drag`.
// Show recommendation #n in a pinned dialog stays on this page: it selects that move and reveals
// its line in the moves drawer under the wall.
// The header (title, scope control, search) is drawn in every state, as in Whole warehouse: it
// stays mounted from loading to loaded, and a failed wall still leaves Whole warehouse and the
// search (epic-10 retro item 86). Once the wall has handled `?loc=`, the URL drops `loc`.
// Moved out of locations-page.tsx in Story 12.2 (epic-10 retro item 89).

import { useRouter } from "next/navigation";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";

import { type PanelPlanData, usePanelPlanData, usePartPanel, WithPartPanel } from "@/components/common/part-panel";
import { ManualMoveAction } from "@/components/common/manual-move-dialog";
import { OtherLocationAction } from "@/components/common/other-location";
import { PlanLoadError, PlanOpening, showsLoadError } from "@/components/common/plan-status";
import { SearchField } from "@/components/common/search-field";
import { moveKey, recommendationsAtVersion } from "@/components/common/wall";
import { useAisleCategoryNames } from "@/lib/api/aisle-categories";
import type { useImportLayout } from "@/lib/api/imports";
import {
  type RecommendationRow,
  usePlanPart,
  usePlanRecommendations,
  usePlanWall,
  type WallView,
} from "@/lib/api/plans";
import { usePlanCommands } from "@/lib/commands";
import { EMPTY_LOCATION_REASON, hoverNoteLines } from "@/lib/copy";
import {
  isSelectedWallMove,
  type LocationParams,
  planStepHref,
  recommendationHref,
  wallMoveQuery,
} from "@/lib/view-state/urls";

import { pinHandledHref, selectMoveHref, storeAisle, type WallScope } from "./aisle-choice";
import { WallDragProvider } from "./drag/drag-context";
import { AisleHeader, LocationsWall } from "./locations-wall";
import { useHiddenMarkers } from "./marker-choice";
import { joinedRow, MovesDrawer } from "./moves-drawer";

export type ScopeSwitch = {
  /** Whole warehouse: keeps the stored aisle and, from One aisle, the selected move. */
  toWarehouse: (moveQuery: Pick<LocationParams, "rec" | "move">) => void;
  /** One aisle on `aisle` (a card, or the control on the chosen aisle; none while the layout is not here). */
  toAisle: (aisle?: string) => void;
  /** Set by a switch: the newly mounted control takes focus, then calls `onFocused`. */
  focusControl: boolean;
  onFocused: () => void;
};

export function AisleMode({
  planId,
  params,
  layout,
  aisle,
  switchScope,
}: {
  planId: string;
  params: LocationParams;
  layout: ReturnType<typeof useImportLayout>;
  aisle: string | undefined;
  switchScope: ScopeSwitch;
}) {
  const wall = usePlanWall(planId, aisle ?? "", aisle !== undefined);
  const panel = usePartPanel(planId, "locations");
  const data = usePanelPlanData(planId, wall, panel.part);
  // While the wall loads or has failed, the panel shows the part's own query (epic-10 retro item 86).
  const partAlone = usePlanPart(planId, panel.part);
  const recommendations = usePlanRecommendations(planId);
  const aisleCategories = useAisleCategoryNames(planId);
  const { disabledReason, sendWithEvents } = usePlanCommands(planId);
  // The kinds of move marker switched off in the Move markers menu (kept per plan in this browser).
  const [hiddenMarkers, setHiddenMarkers] = useHiddenMarkers(planId);
  // Which side asked for the last selection, so the other side scrolls to it.
  const [wallScroll, setWallScroll] = useState<{ code: string; seq: number } | undefined>(undefined);
  const [drawerScroll, setDrawerScroll] = useState<{ key: string; seq: number; reveal?: boolean } | undefined>(
    undefined,
  );
  const router = useRouter();

  // `?loc=` pins that location's dialog once; then the URL drops `loc` (epic-10 retro item 86), so a
  // reload or the stored last view does not pin it again, and a later link to it adds `loc` again.
  const [handledLoc, setHandledLoc] = useState<string | undefined>(undefined);
  if (params.loc === undefined && handledLoc !== undefined) setHandledLoc(undefined);
  const loc = params.loc;
  // Only on a chosen aisle: the pin waits for that aisle's wall.
  const afterPin = aisle === undefined ? undefined : pinHandledHref(planId, aisle, params);
  const onPinHandled = useCallback(() => {
    setHandledLoc(loc);
    if (afterPin !== undefined) window.history.replaceState(null, "", afterPin);
  }, [loc, afterPin]);
  const pinCode = loc !== undefined && loc !== handledLoc && data?.view.aisle === aisle ? loc : undefined;

  // A part opened from the search field: once its detail is here, the wall shows its aisle.
  const followPart = useRef<string | undefined>(undefined);
  const detail = data?.detail;
  useEffect(() => {
    if (detail === undefined || followPart.current !== detail.part) return;
    followPart.current = undefined;
    const target = detail.current_location?.aisle;
    if (target !== undefined && target !== aisle) {
      window.history.replaceState(null, "", planStepHref(planId, "locations", { aisle: target, part: detail.part }));
    }
  }, [detail, aisle, planId]);

  useEffect(() => {
    if (aisle !== undefined) storeAisle(planId, aisle);
  }, [planId, aisle]);

  function select(next: string) {
    window.history.replaceState(null, "", planStepHref(planId, "locations", { aisle: next, part: panel.part }));
  }

  function openList() {
    // The chosen aisle, not the previous aisle's wall still shown while the next one loads; no `loc`.
    const current = aisle ?? data?.view.aisle;
    window.history.replaceState(
      null,
      "",
      planStepHref(planId, "locations", { aisle: current, mode: "list", part: panel.part }),
    );
  }

  // `?rec=` / `?move=` select an entry of the open aisle; any other id selects nothing.
  const selectedMove = data?.view.moves.find((candidate) => isSelectedWallMove(candidate, params));

  function changeScope(next: WallScope) {
    if (next !== "warehouse") return;
    // Without the wall the URL's selection is kept; Whole warehouse ignores an id it does not list.
    switchScope.toWarehouse(selectedMove ? wallMoveQuery(selectedMove) : data ? {} : { rec: params.rec, move: params.move });
  }

  /** The wall and everything under the header, once the wall is here. */
  function wallContent(loaded: PanelPlanData<WallView>, chosen: string): ReactNode {
    // The selected part's current location; the recommendations only at the wall's version (AD-12).
    const selectedCode =
      panel.part !== undefined && loaded.detail?.part === panel.part ? loaded.detail.current_location?.code : undefined;
    const recRows = recommendationsAtVersion(recommendations.data, loaded.view.version);
    // `chosen` is the chosen aisle; `view` may still be the previous aisle while it loads.
    const view = loaded.view;
    const selectedMoveKey = selectedMove ? moveKey(selectedMove) : undefined;
    const noteLines = selectedMove ? hoverNoteLines(selectedMove, joinedRow(selectedMove, recRows)?.reason) : undefined;

    /** `from` is the side that asked: the other side scrolls to the move; a pinned dialog reveals the drawer. */
    function selectMove(key: string, from: "wall" | "drawer" | "dialog") {
      const move = view.moves.find((candidate) => moveKey(candidate) === key);
      if (!move) return;
      // The chosen aisle; a move on the previous aisle's still-shown wall that misses it selects nothing.
      const href = selectMoveHref(planId, chosen, panel.part, move);
      if (href === undefined) return;
      window.history.replaceState(null, "", href);
      if (from !== "drawer") {
        setDrawerScroll((current) => ({ key, seq: (current?.seq ?? 0) + 1, reveal: from === "dialog" }));
      } else {
        const code = move.from_location.aisle === view.aisle ? move.from_location.code : move.to_location.code;
        setWallScroll((current) => ({ code, seq: (current?.seq ?? 0) + 1 }));
      }
    }

    /** Show recommendation #n: its move on this wall, described in the drawer under the wall. */
    function showRecommendation(row: Pick<RecommendationRow, "id" | "status">) {
      const move = view.moves.find((candidate) => candidate.kind === "recommendation" && candidate.recommendation_id === row.id);
      // A recommendation applied to a location in another aisle may touch a cell here without being
      // one of this aisle's moves: only then the Recommendations step shows it.
      if (move) selectMove(moveKey(move), "dialog");
      else router.push(recommendationHref(planId, row));
    }

    return (
      // Drag (Story 12.2): One aisle is the only wall that passes `grid.drag`.
      <WallDragProvider planId={planId} wall={view}>
        {(drag) => (
          <LocationsWall
            planId={planId}
            view={loaded.view}
            layout={layout.data}
            selected={chosen}
            onSelect={select}
            onOpenList={openList}
            onScopeChange={changeScope}
            aisleCategories={aisleCategories}
            hiddenMarkers={hiddenMarkers}
            onHiddenMarkersChange={setHiddenMarkers}
            drawer={
              <MovesDrawer
                planId={planId}
                aisle={view.aisle}
                round={view.round}
                moves={view.moves}
                selectedKey={selectedMoveKey}
                onSelect={(key) => selectMove(key, "drawer")}
                rows={recRows}
                version={view.version}
                savingReason={disabledReason}
                onSend={sendWithEvents}
                otherLocation={(props) => <OtherLocationAction key={props.row.id} planId={planId} {...props} />}
                scrollTo={drawerScroll}
              />
            }
            grid={{
              selectedMoveKey,
              noteLines,
              onSelectMove: (key) => selectMove(key, "wall"),
              scrollTo: wallScroll,
              selectedCode,
              pinCode,
              onPinHandled,
              recommendations: recRows,
              onShowRecommendation: showRecommendation,
              onOpenPart: panel.open,
              // One Manual move… per pinned location: its part and reason follow the data, so a move
              // that empties the location closes its dialog normally and focus returns to the cell.
              manualMove: ({ location, returnFocusRef }) => (
                <ManualMoveAction
                  key={location.location.code}
                  planId={planId}
                  part={location.top_part?.part}
                  emptyReason={EMPTY_LOCATION_REASON}
                  savingReason={disabledReason}
                  initialFrom={location.location.code}
                  returnFocusRef={returnFocusRef}
                />
              ),
              drag,
            }}
          />
        )}
      </WallDragProvider>
    );
  }

  return (
    <WithPartPanel
      planId={planId}
      part={panel.part}
      detail={data ? data.detail : partAlone.data}
      detailError={data ? data.detailError : partAlone.error}
      onClose={panel.close}
    >
      <div className="flex flex-col gap-4 px-page-gutter py-5">
        <AisleHeader
          onScopeChange={changeScope}
          focusScope={switchScope.focusControl}
          onScopeFocused={switchScope.onFocused}
          search={
            <SearchField
              planId={planId}
              onOpenPart={(part, opener) => {
                // The part already open does not move the wall on a later refetch.
                if (part !== panel.part) followPart.current = part;
                panel.open(part, opener);
              }}
            />
          }
        />
        {data && aisle !== undefined ? (
          wallContent(data, aisle)
        ) : showsLoadError(layout.error) ? (
          <PlanLoadError message={layout.error.message} />
        ) : showsLoadError(wall.error) ? (
          <PlanLoadError message={wall.error.message} />
        ) : (
          <PlanOpening planId={planId} />
        )}
      </div>
    </WithPartPanel>
  );
}
