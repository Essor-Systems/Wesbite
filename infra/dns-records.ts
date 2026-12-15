// Worker and R2 custom domains create their own read-only records. TTL 1 means automatic.
export const DNS_RECORDS = [
	{
		id: 'a-booking',
		type: 'A',
		name: 'booking.essorsystems.com',
		content: '192.0.2.1',
		ttl: 1,
		proxied: true,
	},
	{
		id: 'cname-calendar',
		type: 'CNAME',
		name: 'calendar.essorsystems.com',
		content: 'ghs.googlehosted.com',
		ttl: 1,
	},
	{
		id: 'cname-drive',
		type: 'CNAME',
		name: 'drive.essorsystems.com',
		content: 'ghs.googlehosted.com',
		ttl: 1,
	},
	{
		id: 'cname-groups',
		type: 'CNAME',
		name: 'groups.essorsystems.com',
		content: 'ghs.googlehosted.com',
		ttl: 1,
	},
	{
		id: 'cname-mail',
		type: 'CNAME',
		name: 'mail.essorsystems.com',
		content: 'ghs.googlehosted.com',
		ttl: 1,
	},
	{
		id: 'mx-apex-alt2',
		type: 'MX',
		name: 'essorsystems.com',
		priority: 5,
		content: 'alt2.aspmx.l.google.com',
		ttl: 3600,
	},
	{
		id: 'mx-apex-alt3',
		type: 'MX',
		name: 'essorsystems.com',
		priority: 10,
		content: 'alt3.aspmx.l.google.com',
		ttl: 3600,
	},
	{
		id: 'mx-apex-alt1',
		type: 'MX',
		name: 'essorsystems.com',
		priority: 5,
		content: 'alt1.aspmx.l.google.com',
		ttl: 3600,
	},
	{
		id: 'mx-apex-aspmx',
		type: 'MX',
		name: 'essorsystems.com',
		priority: 1,
		content: 'aspmx.l.google.com',
		ttl: 3600,
	},
	{
		id: 'mx-apex-alt4',
		type: 'MX',
		name: 'essorsystems.com',
		priority: 10,
		content: 'alt4.aspmx.l.google.com',
		ttl: 3600,
	},
	{
		id: 'txt-cf2024-1-domainkey',
		type: 'TXT',
		name: 'cf2024-1._domainkey.essorsystems.com',
		content:
			'v=DKIM1; h=sha256; k=rsa; p=MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAiweykoi+o48IOGuP7GR3X0MOExCUDY/BCRHoWBnh3rChl7WhdyCxW3jgq1daEjPPqoi7sJvdg5hEQVsgVRQP4DcnQDVjGMbASQtrY4WmB1VebF+RPJB2ECPsEDTpeiI5ZyUAwJaVX7r6bznU67g7LvFq35yIo4sdlmtZGV+i0H4cpYH9+3JJ78km4KXwaf9xUJCWF6nxeD+qG6Fyruw1Qlbds2r85U9dkNDVAS3gioCvELryh1TxKGiVTkg4wqHTyHfWsp7KD3WQHYJn0RyfJJu6YEmL77zonn7p2SRMvTMP3ZEXibnC9gz3nnhR6wcYL8Q7zXypKTMD58bTixDSJwIDAQAB',
		ttl: 1,
	},
	{
		id: 'txt-dmarc',
		type: 'TXT',
		name: '_dmarc.essorsystems.com',
		content:
			'v=DMARC1; p=none; rua=mailto:561ce4e9a781457a943608b698214510@dmarc-reports.cloudflare.net',
		ttl: 1,
	},
	{
		id: 'txt-apex-spf',
		type: 'TXT',
		name: 'essorsystems.com',
		content: 'v=spf1 include:_spf.mx.cloudflare.net include:_spf.google.com ~all',
		ttl: 3600,
	},
	{
		id: 'txt-apex-google',
		type: 'TXT',
		name: 'essorsystems.com',
		content: 'google-site-verification=A9EbHUofMskjPrs6uyU17yNUEbH8-jQkqgjf1k_XrGc',
		ttl: 3600,
	},
	{
		id: 'txt-gh-essor-systems-o',
		type: 'TXT',
		name: '_gh-essor-systems-o.essorsystems.com',
		content: 'f5dff70f3e',
		ttl: 1,
	},
	{
		id: 'txt-google-domainkey',
		type: 'TXT',
		name: 'google._domainkey.essorsystems.com',
		content:
			'v=DKIM1;k=rsa;p=MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAlWw8rgbbqtksaSk5SOqAgfncdJbXLZ9bW1bm/HU1rTR6q/KLAkfd6QMLPxmeHtj1IcPtKczyf2NsCChzJzOwCCnB35PqG7/AM8QsH8Hmw8+CpYaMAPLkSaioTb4XErg9NYrx15xZy1aNpoyFTGtL8idPNj9tdjnG6siXLFr2ZmV3KxQwUXCwhCBYy+XCI+1jQhXuyJAwgaV7nU983qxOmDHv4VjQ7fHUJ9L8E6eH3OA5t8GzbhzqKA+2yTTMUArL8pU3iSB3JPx6h6ABlgk6eDWso4GczK7iOEhao9+yOddO0NUA3NVX31ZwkAaDdLnzGzZryJU6gsjXGNFph8iUnQIDAQAB',
		ttl: 60,
	},
] as const;

// Existing Resend records imported from Cloudflare. Match TXT quoting exactly for adoption.
export const RESEND_RECORDS = [
	{
		id: 'cname-rsend',
		type: 'CNAME',
		name: 'rsend.essorsystems.com',
		content: 'rsend-euw1.forge.rmta.net',
		ttl: 3600,
	},
	{
		id: 'cname-send',
		type: 'CNAME',
		name: 'send.essorsystems.com',
		content: 'send.forge.rmta.net',
		ttl: 3600,
	},
	{
		id: 'txt-resend-domainkey',
		type: 'TXT',
		name: 'resend._domainkey.essorsystems.com',
		content:
			'"p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQC7nnypM8qfjqE09+vE8FSZ9zbt16KK2GtaqNb8q6m/x7ETeyhX0o8BECkX51EGDoA71HSoZKZ32OqxGkU16FC5eXxxKBupv2WgxiPO5JXycDQFoFctk4emsq1W3bJiUno9ginSuqBXdyWt9dq7JtRzCBVMHqO4lywVmIq/rAL0zwIDAQAB"',
		ttl: 3600,
	},
] as const;
