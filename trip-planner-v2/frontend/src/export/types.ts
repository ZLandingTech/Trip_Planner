export interface MapSnapshotPoint {
  lng: number;
  lat: number;
}

export interface MapSnapshotMarker extends MapSnapshotPoint {
  color: string;
  label: string;
}

export interface MapSnapshotPath {
  color: string;
  weight: number;
  points: MapSnapshotPoint[];
}

export interface MapSnapshotPayload {
  width: number;
  height: number;
  scale: 1 | 2;
  center: MapSnapshotPoint;
  zoom: number;
  markers: MapSnapshotMarker[];
  paths: MapSnapshotPath[];
}
