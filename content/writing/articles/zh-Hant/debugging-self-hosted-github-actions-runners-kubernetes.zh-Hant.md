# Kubernetes 上的 Self-Hosted GitHub Actions Runner 疑難排解

GitHub Actions Job 等待 Runner，不一定代表 Kubernetes 容量不足。使用 Actions Runner Controller（ARC）時，請求會經過多個邊界：GitHub 選擇 Runner Group 與 Label、ARC 接收 Job、Kubernetes 排程 Runner Pod，最後由 Runner 註冊並接手工作。

本文依照這些邊界整理診斷流程，並使用明確標示的合成排程範例。本文不描述任何原始事件的環境或量測結果。

## 沿著請求路徑從 GitHub 查到 Pod

### 1. 檢查 Job 要求的 Label

查看 Job 的 `runs-on` Label 與 Runner Group。若沒有符合兩者的 Runner，Job 就無法派送。

### 2. 確認 GitHub 是否已派送工作

確認 Job 是否正在等待符合條件的 Runner。只有一個 Active Runner 可能是預期狀態，例如只有一個符合條件的 Job 指向該 Scale Set、Scale Set 上限為一，或 GitHub Actions Concurrency Group 限制相關 Job 或 Run 的同時執行數。檢查 Concurrency 設在 Workflow 層級或 Job 層級；只序列化 Workflow Run，不代表同一個 Run 內的平行 Job 也會受限。

### 3. 檢查 ARC 控制路徑

查看 Listener／Controller Event 與 Log，確認 ARC 是否收到 Job 並要求建立 Runner。若沒有建立 Pod，優先檢查 Label、Runner Group 權限、Scale Set 設定及控制器事件。

### 4. 檢查 Runner Pod 與 Node 容量

若已建立 Pod，檢查狀態與 Event。當 `PodScheduled=False` 或 Event 出現 `FailedScheduling` 時，再比較資源 Request、Node 的 `Allocatable` 資源、Taint、Affinity、Selector 與 Quota。單看 `Pending` 階段無法判定是排程失敗；它也可能是在等待映像檔、Volume 或初始化程序。

### 合成排程容量範例

**合成模型，非實際環境量測。** 假設只有一個符合條件的 Node，CPU Allocatable 為 2000m。現有已排程 Pod 的有效 CPU Request 合計為 1900m，剩餘 100m。新 Runner Pod 的有效 CPU Request 為 250m，因此單以 CPU Request 判斷，無法排入該 Node。

| 模型輸入 | 合成數值 |
| --- | ---: |
| Node CPU Allocatable | 2000m |
| 現有 Pod 的有效 CPU Request | 1900m（95%） |
| 剩餘 CPU Request 容量 | 100m |
| 新 Runner Pod 的有效 CPU Request | 250m |
| 此模型的結果 | 依此容量快照，無法排入該 Node |

此模型將 250m 設為一個假定的有效 Pod Request。對實際 Pod，應依其應用程式與 Init Container Request、Sidecar 行為，以及適用時的 Pod Overhead，並參照使用中的 Kubernetes 版本，計算有效 Request。此模型假設只有一個符合條件的 Node、沒有其他資源或放置限制，也沒有可透過 Priority Preemption 釋放足夠 CPU 的低優先序 Pod。實際結果會受有效 Request、其他符合條件的 Node、Taint、Affinity、Quota、其他資源 Request 與優先序／搶占政策影響。以上數值僅供說明，不是任何事件或部署的觀測值。

```bash
kubectl describe pod <runner-pod> -n <runner-namespace>
kubectl describe node <node-name>
kubectl get events -n <runner-namespace> --sort-by=.lastTimestamp
```

## Namespace 與憑證參照檢查

Kubernetes Secret 具有 Namespace 範圍。確認 Runner Scale Set 及其控制器指向預期 Namespace，並確認所需憑證位於實際消費該憑證的元件所預期的 Namespace。不要只為了讓 Pod 啟動就把 Secret 值複製到其他 Namespace；應先確認參照路徑與存取邊界。

## Workflow 平行度與 Runner 容量是不同問題

Scale Set 無法平行執行同一個 GitHub Actions Job 內的多個 Step。若多個獨立映像是在同一 Job 的不同 Step 建置，它們會依序執行。若相依關係允許，拆成不同 Job 可讓不同 Runner 同時處理；但測試、相依關係及發布條件仍須保持明確。

## 安全的疑難排解順序

1. 記錄等待中的 Job、要求的 Label 與 Runner Group。
2. 確認 GitHub 是否已將工作派送給符合條件的 Runner。
3. 檢查 ARC Listener／Controller Event，以及是否已要求建立 Runner Pod。
4. 若 Pod 為 `Pending`，檢查 Event，並比較有效 Request、符合條件 Node 的 `Allocatable` 資源與放置限制。
5. 檢查 Namespace 範圍內的憑證參照，不要暴露或複製 Secret 值。
6. 修改容量前，比對 Scale Set 上限與 Workflow Job 邊界。
7. 修改後確認 Runner 已註冊並完成測試 Job；單有設定變更不代表已恢復。

## 參考資料

- [GitHub：使用 Actions Runner Controller 部署 Runner Scale Set](https://docs.github.com/en/actions/how-tos/manage-runners/use-actions-runner-controller/deploy-runner-scale-sets)
- [GitHub Actions Workflow 與 Job Concurrency](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency)
- [Kubernetes kube-scheduler](https://kubernetes.io/docs/concepts/scheduling-eviction/kube-scheduler/)
- [Kubernetes Node Allocatable 資源](https://kubernetes.io/docs/tasks/administer-cluster/reserve-compute-resources/)
- [Kubernetes 資源 Request 與 Limit](https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/)
- [Kubernetes 有效 Pod Request 與 Limit](https://kubernetes.io/docs/concepts/resource-management/effective-pod-requests-limits/)
- [Kubernetes Pod 優先序與 Preemption](https://kubernetes.io/docs/concepts/scheduling-eviction/pod-priority-preemption/)
