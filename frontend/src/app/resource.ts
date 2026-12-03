import { linkedSignal, Resource, resourceFromSnapshots, ResourceSnapshot } from '@angular/core';

/** Keeps the previous value available while a replacement is loading. */
export function withPreviousValue<T>(input: Resource<T>): Resource<T> {
  const snapshots = linkedSignal<ResourceSnapshot<T>, ResourceSnapshot<T>>({
    source: () => input.snapshot(),
    computation: (snapshot, previous) => {
      if (snapshot.status === 'loading' && previous && previous.value.status !== 'error') {
        return { status: 'loading', value: previous.value.value };
      }
      return snapshot;
    }
  });
  return resourceFromSnapshots(snapshots);
}
