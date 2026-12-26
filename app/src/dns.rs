//! Résolution DNS avec les serveurs configurés sur le poste, à la demande de l'interface.
use hickory_resolver::{
    TokioResolver,
    proto::rr::{RData, RecordType},
};

#[derive(Debug, PartialEq)]
pub enum DnsError {
    BadQuery,
    Unavailable,
}

pub fn record_type(name: &str) -> Option<RecordType> {
    Some(match name {
        "TXT" => RecordType::TXT,
        "A" => RecordType::A,
        "AAAA" => RecordType::AAAA,
        "MX" => RecordType::MX,
        "PTR" => RecordType::PTR,
        _ => return None,
    })
}

/// Noms de messagerie : lettres, chiffres, tiret, souligné. Rien d'autre n'est transmis au DNS.
pub fn valid_name(name: &str) -> bool {
    !name.is_empty()
        && name.len() <= 253
        && name.split('.').all(|l| {
            (1..=63).contains(&l.len())
                && l.bytes()
                    .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
        })
}

fn render(data: &RData) -> Option<String> {
    Some(match data {
        RData::A(a) => a.0.to_string(),
        RData::AAAA(a) => a.0.to_string(),
        RData::MX(mx) => format!(
            "{} {}",
            mx.preference,
            mx.exchange.to_utf8().trim_end_matches('.')
        ),
        RData::PTR(p) => p.0.to_utf8().trim_end_matches('.').to_owned(),
        // Un TXT long est découpé en morceaux de 255 octets, à recoller sans séparateur.
        RData::TXT(t) => {
            let bytes: Vec<u8> = t
                .txt_data
                .iter()
                .flat_map(|part| part.iter().copied())
                .collect();
            String::from_utf8_lossy(&bytes).into_owned()
        }
        _ => return None,
    })
}

pub async fn lookup(
    resolver: &TokioResolver,
    name: &str,
    kind: &str,
) -> Result<Vec<String>, DnsError> {
    let kind = record_type(kind).ok_or(DnsError::BadQuery)?;
    let name = name.trim_end_matches('.');
    if !valid_name(name) {
        return Err(DnsError::BadQuery);
    }
    // Point final : pas de suffixe de recherche de l'entreprise ajouté au nom.
    match resolver.lookup(format!("{name}."), kind).await {
        Ok(found) => Ok(found
            .answers()
            .iter()
            .filter(|r| r.record_type() == kind)
            .filter_map(|r| render(&r.data))
            .collect()),
        Err(e) if e.is_no_records_found() || e.is_nx_domain() => Ok(Vec::new()),
        Err(_) => Err(DnsError::Unavailable),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn filters_names() {
        assert!(valid_name("s1._domainkey.exemple.fr"));
        for bad in [
            "",
            "a..b",
            "a b.fr",
            "exemple.fr/x",
            "é.fr",
            &"a".repeat(64),
            &"a.".repeat(200),
        ] {
            assert!(!valid_name(bad), "{bad}");
        }
    }

    #[test]
    fn filters_types() {
        assert_eq!(record_type("TXT"), Some(RecordType::TXT));
        assert_eq!(record_type("AXFR"), None);
    }
}
