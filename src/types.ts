/** Frozen public contract, schema version 1. Do not change without team agreement. */
export interface ReliefRequest {
  id: string
  schemaVersion: number
  shelterId: string
  locationName: string
  affectedPeople: number
  resources: {
    foodPackets: number
    waterBottles: number
    shelterKits: number
  }
  urgency: 'low' | 'medium' | 'high' | 'critical'
  createdAt: string
  sourceDeviceId: string
  status: 'pending' | 'imported' | 'review' | 'confirmed'
  notes?: string
}
