import UIKit

/// The logo while the first page loads, and what shows when there's no signal.
final class CoverView: UIView {
    var onRetry: (() -> Void)?
    private let logo = UIImageView(image: UIImage(named: "Logo"))
    private let words = UILabel()
    private let button = UIButton(configuration: .filled())

    override init(frame: CGRect) {
        super.init(frame: frame)
        backgroundColor = .black
        logo.contentMode = .scaleAspectFit
        words.text = "no signal down here"
        words.font = .systemFont(ofSize: 18, weight: .bold)
        words.textColor = .white
        words.adjustsFontForContentSizeCategory = true
        button.configuration?.title = "try again"
        button.configuration?.baseBackgroundColor = UIColor(red: 1, green: 0.84, blue: 0.04, alpha: 1)
        button.configuration?.baseForegroundColor = .black
        button.configuration?.cornerStyle = .capsule
        button.addAction(UIAction { [weak self] _ in self?.onRetry?() }, for: .touchUpInside)
        for piece in [logo, words, button] {
            piece.translatesAutoresizingMaskIntoConstraints = false
            addSubview(piece)
            piece.centerXAnchor.constraint(equalTo: centerXAnchor).isActive = true
        }
        NSLayoutConstraint.activate([
            // The same spot and size as the launch screen, so one turns into the other.
            logo.centerYAnchor.constraint(equalTo: centerYAnchor),
            words.topAnchor.constraint(equalTo: logo.bottomAnchor, constant: 28),
            button.topAnchor.constraint(equalTo: words.bottomAnchor, constant: 16),
        ])
        wait()
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { nil }

    func wait() {
        words.isHidden = true
        button.isHidden = true
    }

    func lost() {
        words.isHidden = false
        button.isHidden = false
        isHidden = false
        alpha = 1
        UIAccessibility.post(notification: .screenChanged, argument: words)
    }

    func open() {
        guard !isHidden else { return }
        UIView.animate(withDuration: 0.25) { self.alpha = 0 } completion: { _ in self.isHidden = self.alpha == 0 }
    }
}

/// A short note at the top of the screen.
final class PillView: UIView {
    private let words = UILabel()
    private let spinner = UIActivityIndicatorView(style: .medium)
    private var turn = 0

    override init(frame: CGRect) {
        super.init(frame: frame)
        backgroundColor = UIColor(white: 0.12, alpha: 1)
        layer.cornerRadius = 19
        alpha = 0
        isUserInteractionEnabled = false
        words.font = .systemFont(ofSize: 14, weight: .semibold)
        words.textColor = .white
        spinner.color = .white
        let row = UIStackView(arrangedSubviews: [spinner, words])
        row.spacing = 8
        row.translatesAutoresizingMaskIntoConstraints = false
        addSubview(row)
        NSLayoutConstraint.activate([
            heightAnchor.constraint(equalToConstant: 38),
            row.centerYAnchor.constraint(equalTo: centerYAnchor),
            row.leadingAnchor.constraint(equalTo: leadingAnchor, constant: 16),
            row.trailingAnchor.constraint(equalTo: trailingAnchor, constant: -16),
        ])
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { nil }

    func say(_ text: String, spin: Bool = false) {
        turn += 1
        let mine = turn
        words.text = text
        spin ? spinner.startAnimating() : spinner.stopAnimating()
        UIView.animate(withDuration: 0.2) { self.alpha = 1 }
        UIAccessibility.post(notification: .announcement, argument: text)
        guard !spin else { return }
        DispatchQueue.main.asyncAfter(deadline: .now() + 3) { if self.turn == mine { self.hide() } }
    }

    func hide() {
        turn += 1
        UIView.animate(withDuration: 0.2) { self.alpha = 0 }
    }
}
