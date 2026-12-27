export const initialLoad = $state({
  koito: false
});

export function markKoitoReady() {
  initialLoad.koito = true;
}
