# 刪除 EKS 安全群組前先檢查相依性

ENI 已解除附掛，不代表 Security Group 已無人使用或可以安全刪除：其他 Security Group 可能仍引用它，且它也可能有 VPC 關聯。

本文提供一個唯讀分析器，列出 EC2 API 可查到的這些關係，供操作者檢視。它不判斷群組是否已廢棄、不核准刪除，也不會修改 AWS 資源。

## 分析器會檢查什麼

- 呼叫者帳戶、目標安全群組擁有者、目標群組 ID 與 VPC ID。
- 目前列出該安全群組的 Network Interface。
- 列出 Ingress 或 Egress 規則引用目標群組的 Security Group ID；不輸出符合條件的規則細節，例如權限、協定或連接埠範圍。
- API 回報的目標群組 VPC 關聯。

分析器會分別發出多個唯讀查詢，輸出不是同一時間點的原子快照。EC2 文件說明資源變更可能不會立即反映在後續查詢中；若剛變更過資源，請等狀態傳播後重新分析，再進行任何另行核准的操作。

## 需求條件

- Bash、支援 `ec2 describe-security-group-vpc-associations` 的 AWS CLI v2，以及 `jq`。
- 目標帳戶憑證。將 `AWS_PROFILE` 設為預期的本機 Profile，或設定預設憑證。分析器會呼叫 `sts get-caller-identity`，並比對明確指定的預期帳戶。AWS 不要求為 `GetCallerIdentity` 額外授予 IAM 權限。
- 唯讀權限：`ec2:DescribeSecurityGroups`、`ec2:DescribeNetworkInterfaces` 與 `ec2:DescribeSecurityGroupVpcAssociations`。

Region 會明確傳給 AWS CLI；腳本不自行維護 Region 名稱清單。若指定 Region 無法執行這些唯讀查詢，分析器會停止並回報 CLI／API 錯誤。

## 唯讀分析器

將以下內容儲存為 `sg-dependency-analyzer.sh`。

```bash
#!/usr/bin/env bash
set -Eeuo pipefail

EXPECTED_ACCOUNT=""
REGION=""
EXPECTED_VPC=""
GROUP_ID=""

usage() {
  cat <<'USAGE'
Usage:
  sg-dependency-analyzer.sh --expected-account ACCOUNT_ID --region REGION \
    --vpc-id VPC_ID --group-id SG_ID

This tool performs read-only discovery. It does not delete groups or change rules.
USAGE
}

fail() {
  printf 'ERROR: %s\n' "$*" >&2
  exit 1
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --expected-account) [[ $# -ge 2 ]] || fail 'missing value for --expected-account'; EXPECTED_ACCOUNT="$2"; shift 2 ;;
    --region) [[ $# -ge 2 ]] || fail 'missing value for --region'; REGION="$2"; shift 2 ;;
    --vpc-id) [[ $# -ge 2 ]] || fail 'missing value for --vpc-id'; EXPECTED_VPC="$2"; shift 2 ;;
    --group-id) [[ $# -ge 2 ]] || fail 'missing value for --group-id'; GROUP_ID="$2"; shift 2 ;;
    --help|-h) usage; exit 0 ;;
    *) usage >&2; fail "unknown argument: $1" ;;
  esac
done

[[ "$EXPECTED_ACCOUNT" =~ ^[0-9]{12}$ ]] || fail 'provide an explicit 12-digit --expected-account'
[[ -n "$REGION" ]] || fail 'provide an explicit --region; the AWS CLI/API will validate it'
[[ "$EXPECTED_VPC" =~ ^vpc-[0-9a-f]+$ ]] || fail 'provide an explicit --vpc-id'
[[ "$GROUP_ID" =~ ^sg-[0-9a-f]+$ ]] || fail 'provide one explicit --group-id'
command -v aws >/dev/null 2>&1 || fail 'aws CLI is required'
command -v jq >/dev/null 2>&1 || fail 'jq is required'

CALLER_ACCOUNT="$(aws sts get-caller-identity --query Account --output text --region "$REGION")"
[[ "$CALLER_ACCOUNT" == "$EXPECTED_ACCOUNT" ]] || fail 'caller account does not match --expected-account'

GROUP_JSON="$(aws ec2 describe-security-groups --group-ids "$GROUP_ID" --region "$REGION" --output json)"
[[ "$(jq '.SecurityGroups | length' <<<"$GROUP_JSON")" == 1 ]] || fail 'expected exactly one security group'
[[ "$(jq -r '.SecurityGroups[0].GroupId' <<<"$GROUP_JSON")" == "$GROUP_ID" ]] || fail 'returned group ID does not match target'
GROUP_NAME="$(jq -r '.SecurityGroups[0].GroupName' <<<"$GROUP_JSON")"
GROUP_OWNER="$(jq -r '.SecurityGroups[0].OwnerId' <<<"$GROUP_JSON")"
GROUP_VPC="$(jq -r '.SecurityGroups[0].VpcId' <<<"$GROUP_JSON")"
[[ "$GROUP_OWNER" == "$EXPECTED_ACCOUNT" ]] || fail 'target group owner does not match --expected-account'
[[ "$GROUP_VPC" == "$EXPECTED_VPC" ]] || fail 'target group VPC does not match --vpc-id'

ENI_JSON="$(aws ec2 describe-network-interfaces --filters "Name=group-id,Values=$GROUP_ID" --region "$REGION" --output json)"
ENI_IDS="$(jq -r '[.NetworkInterfaces[]?.NetworkInterfaceId] | sort | join(", ")' <<<"$ENI_JSON")"
INGRESS_JSON="$(aws ec2 describe-security-groups --filters "Name=ip-permission.group-id,Values=$GROUP_ID" --region "$REGION" --output json)"
INGRESS_REFS="$(jq -r '[.SecurityGroups[]?.GroupId] | unique | sort | join(", ")' <<<"$INGRESS_JSON")"
EGRESS_JSON="$(aws ec2 describe-security-groups --filters "Name=egress.ip-permission.group-id,Values=$GROUP_ID" --region "$REGION" --output json)"
EGRESS_REFS="$(jq -r '[.SecurityGroups[]?.GroupId] | unique | sort | join(", ")' <<<"$EGRESS_JSON")"
ASSOCIATIONS_JSON="$(aws ec2 describe-security-group-vpc-associations --filters "Name=group-id,Values=$GROUP_ID" --region "$REGION" --output json)"
VPC_ASSOCIATIONS="$(jq -r '[.SecurityGroupVpcAssociations[]? | select(.State != "disassociated") | "\(.VpcId) [\(.State)]"] | sort | join(", ")' <<<"$ASSOCIATIONS_JSON")"

printf 'Security Group Dependency Analysis (read-only)\n'
printf '  Account: %s\n  Region: %s\n  VPC: %s\n  Security group: %s (%s)\n' \
  "$CALLER_ACCOUNT" "$REGION" "$GROUP_VPC" "$GROUP_ID" "$GROUP_NAME"
printf '  ENIs associated with this Security Group: %s\n' "${ENI_IDS:-none reported}"
printf '  Inbound security-group references: %s\n' "${INGRESS_REFS:-none reported}"
printf '  Outbound security-group references: %s\n' "${EGRESS_REFS:-none reported}"
printf '  VPC associations: %s\n' "${VPC_ASSOCIATIONS:-none reported}"
printf '\nNo AWS resources or security-group rules were changed.\n'
printf 'Queries cover STS caller identity and EC2 relationships only; no EKS dependency graph is built.\n'
printf 'This report is not deletion approval or proof that no external/IaC reference exists.\n'
printf 'The queries are separate observations, not an atomic snapshot. Recheck before any separately approved change.\n'
```

## 執行分析

先將環境變數設為預期的操作範圍，再執行分析器；下列命令不會填入任何帳戶或資源識別值。

```bash
./sg-dependency-analyzer.sh \
  --expected-account "$EXPECTED_ACCOUNT" \
  --region "$AWS_REGION" \
  --vpc-id "$VPC_ID" \
  --group-id "$SECURITY_GROUP_ID"
```

輸出會列出目標及查詢所回報的關係。`none reported` 只表示這些查詢在各自回傳結果時沒有找到符合項目。

## 分析結果無法證明什麼

分析器僅透過 STS 檢查呼叫者身分，並透過 EC2 Describe API 查詢上述關係。它不會將 Security Group 對應至 EKS Cluster 或受管 EKS 資源，也不會建立完整的 EKS 相依圖。它也不檢查 Infrastructure as Code、Launch Template、部署系統、外部資源清單、無法查詢到的跨帳戶相依性、未來使用計畫或團隊擁有權。因此，它無法證明刪除安全。操作者若考慮另行刪除，仍須先確認擁有團隊及資源生命週期。

AWS 文件指出，若 Security Group 附掛在 Instance 或 Network Interface、被同一 VPC 的其他 Security Group 引用，或具有 VPC 關聯，`DeleteSecurityGroup` 可能回覆 `DependencyViolation`。這說明為何 ENI 為零仍不足以決定能否刪除，但相依性報告本身不是刪除核准。

## 參考資料

- [Amazon EC2 `DeleteSecurityGroup` API](https://docs.aws.amazon.com/AWSEC2/latest/APIReference/API_DeleteSecurityGroup.html)
- [AWS CLI `describe-security-groups` 篩選條件](https://docs.aws.amazon.com/cli/latest/reference/ec2/describe-security-groups.html)
- [AWS CLI `describe-security-group-vpc-associations`](https://docs.aws.amazon.com/cli/latest/reference/ec2/describe-security-group-vpc-associations.html)
- [Amazon EC2 API 的 Eventual Consistency](https://docs.aws.amazon.com/ec2/latest/devguide/eventual-consistency.html)
