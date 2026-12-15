# Debugging Self-Hosted GitHub Actions Runners on Kubernetes

A GitHub Actions job waiting for a runner is not automatically a Kubernetes capacity problem. With Actions Runner Controller (ARC), the request crosses several boundaries: GitHub selects a runner group and labels, ARC observes the job, Kubernetes schedules a runner Pod, and the runner registers to receive work.

This guide follows those boundaries and uses a clearly labeled synthetic scheduling example. It asserts no environment attribution or observed measurements.

## Follow the request from GitHub to the Pod

### 1. Read the job's requested labels

Check the job's `runs-on` labels and runner group. A queued job cannot be assigned if no eligible runner matches both.

### 2. Check whether GitHub has assigned a runner

Confirm that the job is queued for a compatible runner. One active runner can be expected when only one eligible job targets the scale set, the scale-set maximum is one, or a GitHub Actions concurrency group limits the relevant job or run. Check whether concurrency is set at the workflow or job level; serializing workflow runs does not by itself prevent parallel jobs inside one run.

### 3. Inspect ARC's control path

Check listener/controller events and logs to see whether ARC observed the job and requested a runner. If no Pod is created, investigate labels, runner group access, scale-set configuration, and controller events.

### 4. Inspect the runner Pod and node capacity

If a Pod is created, inspect its status and events. When `PodScheduled=False` or events report `FailedScheduling`, compare resource requests with node `Allocatable` resources, taints, affinity, selectors, and quotas. The `Pending` phase alone does not prove a scheduling failure; it can also include image, volume, or initialization waits.

### Synthetic scheduling-capacity example

**Synthetic model—not observed environment data.** Assume one node is eligible and has 2000m CPU allocatable. Existing scheduled Pods have 1900m of effective CPU requests, leaving 100m of request capacity. The new runner Pod has an effective CPU request of 250m, so it cannot fit on that node by CPU requests alone.

| Model input | Synthetic value |
| --- | ---: |
| Node CPU allocatable | 2000m |
| Existing Pods’ effective CPU requests | 1900m (95%) |
| Remaining CPU request capacity | 100m |
| New runner Pod effective CPU request | 250m |
| Result in this model | Not schedulable on this node with this snapshot |

The 250m is a stipulated effective Pod request for this model. For a real Pod, calculate the effective request from its application and init-container requests, sidecar behavior, and Pod overhead where configured, using the Kubernetes version in use. This model assumes one eligible node, no other resource or placement constraints, and no lower-priority Pod eligible for preemption that would make the runner fit. In real clusters, effective requests, other eligible nodes, taints, affinity, quotas, other resource requests, and priority/preemption policy can change the result. The values are illustrative, not observations from an incident or deployment.

```bash
kubectl describe pod <runner-pod> -n <runner-namespace>
kubectl describe node <node-name>
kubectl get events -n <runner-namespace> --sort-by=.lastTimestamp
```

## Namespace and credential-reference checks

Kubernetes Secrets are namespace-scoped. Check that the runner scale set and its controller reference the intended namespace and that required credentials are available in the namespace expected by the component that consumes them. Do not copy secret values to another namespace merely to make a Pod start; confirm the reference path and access boundary first.

## Workflow concurrency is separate from runner capacity

A scale set cannot parallelize steps inside one GitHub Actions job. If independent image builds are separate steps in one job, they run sequentially. Splitting them into separate jobs can allow separate runners to work concurrently, provided dependencies, tests, and publication conditions remain explicit.

## A safe troubleshooting order

1. Record the queued job, requested labels, and runner group.
2. Confirm whether GitHub assigned the job to an eligible runner.
3. Check ARC listener/controller events and whether a runner Pod was requested.
4. If the Pod is `Pending`, inspect its events and compare effective requests with each eligible node's `Allocatable` resources and placement constraints.
5. Check namespace-scoped credential references without exposing or duplicating secret values.
6. Compare scale-set limits and workflow job boundaries before changing capacity.
7. After a change, verify runner registration and completion of a test job; do not treat a configuration edit alone as proof of recovery.

## References

- [GitHub: Deploying runner scale sets with Actions Runner Controller](https://docs.github.com/en/actions/how-tos/manage-runners/use-actions-runner-controller/deploy-runner-scale-sets)
- [GitHub Actions workflow and job concurrency](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency)
- [Kubernetes kube-scheduler](https://kubernetes.io/docs/concepts/scheduling-eviction/kube-scheduler/)
- [Kubernetes Node Allocatable resources](https://kubernetes.io/docs/tasks/administer-cluster/reserve-compute-resources/)
- [Kubernetes resource requests and limits](https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/)
- [Kubernetes effective Pod requests and limits](https://kubernetes.io/docs/concepts/resource-management/effective-pod-requests-limits/)
- [Kubernetes Pod Priority and Preemption](https://kubernetes.io/docs/concepts/scheduling-eviction/pod-priority-preemption/)
