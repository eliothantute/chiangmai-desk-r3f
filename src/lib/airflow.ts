import * as THREE from "three";

// Souffle du mini ventilateur (écrit par MiniFan à chaque image) : position de la tête, cap (lacet monde) et puissance
// 0..1 (TURBO = 1). windAt(p) renvoie le vent en un point : direction du souffle × puissance × cône × atténuation.
export const airflow = { pos: new THREE.Vector3(), yaw: 0, power: 0 };
const fwd = new THREE.Vector3(), to = new THREE.Vector3();
const CONE_COS = Math.cos(0.42); // demi-ouverture du cône de souffle (~24°)

export function windAt(p: THREE.Vector3, out: THREE.Vector3) {
  out.set(0, 0, 0);
  if (airflow.power < 0.01) return 0;
  fwd.set(Math.sin(airflow.yaw), 0, Math.cos(airflow.yaw));
  to.subVectors(p, airflow.pos).setY(0);
  const d = to.length();
  if (d < 1e-4) return 0;
  const cone = THREE.MathUtils.smoothstep(to.dot(fwd) / d, CONE_COS, 1);
  const s = airflow.power * cone / (1 + (d / 0.45) ** 2);
  out.copy(fwd).multiplyScalar(s);
  return s;
}

// tapotement sur la table : point d'impact (les objets proches vacillent)
export const TABLE_TAP = "table-tap";

// inspection en dev (captures de contrôle)
if (typeof window !== "undefined" && process.env.NODE_ENV !== "production") (window as unknown as { __airflow: unknown }).__airflow = { airflow, windAt };
