# 跨 Region WAF 遷移：保留 Provider 與 Consumer 相依性

若一個 Stack 提供的值仍被另一個 Stack 使用，應等所有 Consumer 都切換後，才移除舊值。這種 Provider–Consumer 變更順序也適用於 Web ACL 遷移；但實際引用機制必須由已部署的 Template 確認。

本文整理 CloudFormation 有文件支持的行為及一般遷移順序，不重建特定歷史跨 Region 部署，也不推定使用了某一種 CDK 機制；目前沒有原始 Template 與 CDK 版本可供驗證。

## CloudFormation 原生 Export 的行為

CloudFormation 原生 `Export` 與 `Fn::ImportValue` 必須位於同一個 AWS 帳戶與 Region。原生 Export 被 Import 時，CloudFormation 會阻止輸出端修改或移除它。因此，不能假設跨 Region WAF 整合使用原生的跨 Region Import。將此規則套用到特定事故前，先檢查已部署的 Template，確認實際相依機制。

## 依相依順序遷移

1. **盤點目前關係。** 找出提供 Web ACL 引用的 Stack、使用該值的 Stack，以及各 Stack 所在 Region。檢查已部署的 Stack Template 與任何傳遞此值的生成資源。
2. **建立替代值並保留舊值。** 檢視 Provider 變更，確認建立替代值時不會移除仍被 Consumer 使用的輸出。
3. **更新 Consumer。** 依 Template 中實際存在的機制，改用新的 Web ACL。保留舊值直到 Consumer 切換完成。
4. **驗證 Consumer 變更。** 檢查已部署的 Consumer Template 與 Web ACL 關聯。若為同一 Region 的原生 Export，使用 CloudFormation Import 清單確認舊 Export 已無 Consumer。若是其他機制，則檢查對應的已部署資源。
5. **最後移除舊值。** 確認並驗證 Consumer 不再依賴舊值後，才更新 Provider 移除舊輸出。檢視最後的變更集，確保沒有非預期的 WAF 關聯變更。

若 Stack 處於 rollback 失敗狀態，先檢查實際部署的 Template 與失敗資源，再選擇恢復程序。其他 Stack 或 CDK 版本的資源跳過指令，不是通用恢復方案。

## 驗證方式與限制

確認 Provider 與 Consumer Stack 都達到預期穩定狀態、Consumer 指向預期 Web ACL，且沒有原生 Import 或生成的相依資源繼續讀取舊值。CloudFront 設定或部署狀態能確認設定狀態，但不足以單獨證明端到端服務可用。

現有資料沒有獨立的 uptime、latency 或 error-rate 證據，因此本文不宣稱零停機。本文也不判定任何特定跨 Region 部署使用的機制；確認該機制需要已部署的 Template 與版本資訊。

## 參考資料

- [CloudFormation `Fn::ImportValue`](https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/intrinsic-function-reference-importvalue.html)
- [CloudFormation `ListImports`](https://docs.aws.amazon.com/AWSCloudFormation/latest/APIReference/API_ListImports.html)
