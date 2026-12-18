# AWS origin for Mandingo Foundry

The Cloudflare Worker serves the browser-only studio until an HTTPS origin and matching high-entropy origin token are configured. An unset origin leaves checkout off. This directory prepares a single-server production candidate. No paid infrastructure is created by committing these files.

## Prerequisites

Use a private subnet with NAT and two public subnets in the same VPC, an ACM certificate for the origin hostname, and a private ECR repository. Store the runtime file as a plain multiline SecretString in AWS Secrets Manager using the default service key. Start with engine/.env.example. Omit comments and quotes. Generate ORIGIN_TOKEN with at least 32 random bytes. Do not put credentials in source control. This deployment uses the instance role to read just the named application secret. Administrators with Docker or instance access can read runtime secrets. Migrate signing to managed key custody before funding the service.

## Build and release

Build from the repository root with a designated AWS account, region and ECR repository. The container build runs tests and compiles both contracts. Use an immutable image digest. The example assumes a pre-existing repository with scanning enabled.

```bash
export REPO=mandingo-foundry
export REGISTRY="$(aws sts get-caller-identity --query Account --output text).dkr.ecr.$AWS_REGION.amazonaws.com"
aws ecr get-login-password --region "$AWS_REGION" | docker login --username AWS --password-stdin "$REGISTRY"
docker buildx build --platform linux/amd64 --push -t "$REGISTRY/$REPO:$(git rev-parse HEAD)" .
aws ecr describe-images --repository-name "$REPO" --image-ids imageTag="$(git rev-parse HEAD)" --query 'imageDetails[0].imageDigest' --output text
aws cloudformation validate-template --template-body file://aws/foundry.yaml
```

Review the image scan, template cost and IAM change set before creating the stack. Supply the digest including the sha256 prefix, subnet IDs, VPC, ACM certificate ARN, Secrets Manager ARN and repository. Allow CAPABILITY_IAM. The stack provisions a private m6i.xlarge instance, 250 GiB encrypted gp3 disk, load balancer, target group, HTTPS listener, security groups and role. No inbound SSH is configured. Use Systems Manager for operations. Point an origin-only DNS name covered by the certificate at OriginDNS. Test /healthz, confirm non-health requests without the Worker token return 403, then configure the Worker secret ORIGIN_TOKEN and HTTPS FOUNDRY_ORIGIN. Do not route it back to mandingofoundry.com. Keep the browser beta in place during private staging.

## Acceptance and operations

1. Exercise local export, duplicate payment rejection, disk quota limits, session isolation, recovery from worker restarts, malicious archive handling and restoration from a snapshot. Harden the single-process engine with isolated render workers, request limits, paid account authentication and monitoring before exposing the origin. Set edge and origin request sizes to the lower supported limit. Use direct multipart object uploads for large masters.
2. Validate deployed factory bytecode, owner, receiver, signer, chain, USDC address and split on a test network. The current chain map is mainnet only. Add isolated test chain IDs before end-to-end testing. Require independent contract review and a capped gas budget. Verify the CAR import API, retrieval and redundant pinning independently. The local hash confirms bytes only.
3. Configure a dedicated Stripe test environment. Set APP_URL to the HTTPS studio origin and use a matching test price or omit STRIPE_SINGLE_PRICE for test mode. Register checkout.session.completed at /webhooks/stripe, passing the original body and Stripe-Signature header. Test a signed event and idempotent replay. The live catalog price in the example belongs to the $19 service. Leave PAYMENTS disabled and ENABLE_SIGNING set to NO until full fulfillment, reconciliation and refunds are tested.
4. Monitor the HTTPS load balancer, pending payments, failed jobs, disk usage and signing balances. Set encrypted backups and restore tests for /var/lib/foundry. Only run one signing worker and one SQLite writer per state volume. Drain jobs before updates. Updating user data is not an in-place application rollout. Use Systems Manager to pull the reviewed digest and recreate the container with the existing data mount. For rollback restore the previous digest against a compatible database and reconcile pending nonces before enabling signing.
5. To disconnect the origin, remove FOUNDRY_ORIGIN from the Worker. Stop incoming paid orders before planned maintenance and reconcile open invoices. The instance and volume are retained by design and can continue to incur charges after stack deletion. Resolve retained-resource dependencies and securely retire them after backup verification.
